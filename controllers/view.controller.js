const path = require("path");
const asyncWrapper = require("../middlewares/viewWrapper");
const generateJWT = require("../utils/generateJWT");
const userRoles = require("../utils/roles");
const levels = require("../utils/levels");

const User = require("../models/user.model");
const Course = require("../models/course.model");
const Enrollment = require("../models/enrollment.model");
const Lesson = require("../models/lesson.model");
const Review = require("../models/review.model");

const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: 10 * 60 * 1000, // 10 minutes — matches generateJWT's expiresIn
  sameSite: "lax",
};

// If a new file was uploaded, returns its public path; otherwise undefined
// (so callers can spread it into an update without clobbering the old one).
function uploadedThumbnailPath(req) {
  return req.file ? `/uploads/courses/${req.file.filename}` : undefined;
}

async function attachRatings(courses) {
  const ids = courses.map((c) => c._id);
  const stats = await Review.aggregate([
    { $match: { course: { $in: ids } } },
    { $group: { _id: "$course", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  return courses.map((c) => {
    const s = byId.get(String(c._id));
    return {
      ...c,
      avgRating: s ? Math.round(s.avg * 10) / 10 : null,
      ratingCount: s ? s.count : 0,
    };
  });
}

/* ---------------------------- Public pages ---------------------------- */

const home = asyncWrapper(async (req, res) => {
  const { category, level, q, sort } = req.query;
  const filter = {};
  if (category) filter.category = category;
  if (level) filter.level = level;
  if (q) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ courseName: regex }, { description: regex }, { category: regex }];
  }

  let sortSpec = { _id: -1 };
  if (sort === "price_asc") sortSpec = { price: 1 };
  else if (sort === "price_desc") sortSpec = { price: -1 };

  const [rawCourses, categories] = await Promise.all([
    Course.find(filter).sort(sortSpec).lean(),
    Course.distinct("category"),
  ]);

  let courses = await attachRatings(rawCourses);
  if (sort === "rating") {
    courses = courses.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));
  }

  res.render("index", {
    title: "yassinworkspace — Courses",
    courses,
    categories,
    levels,
    activeCategory: category || "",
    activeLevel: level || "",
    q: q || "",
    sort: sort || "",
  });
});

const courseDetails = asyncWrapper(async (req, res) => {
  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) {
    return res.status(404).render("error", {
      title: "Course not found",
      message: "That course doesn't exist or may have been removed.",
    });
  }

  const [lessons, reviews, ratingStats] = await Promise.all([
    Lesson.find({ course: course._id }).sort({ order: 1, createdAt: 1 }),
    Review.find({ course: course._id }).populate("user", "firstName lastName").sort({ createdAt: -1 }),
    Review.aggregate([
      { $match: { course: course._id } },
      { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
  ]);

  let enrollment = null;
  let myReview = null;
  if (req.user) {
    enrollment = await Enrollment.findOne({ user: req.user._id, course: course._id });
    myReview = reviews.find((r) => String(r.user._id) === String(req.user._id)) || null;
  }

  const completedSet = new Set((enrollment?.completedLessonIds || []).map((id) => String(id)));

  res.render("course-details", {
    title: course.courseName,
    course,
    enrollment,
    lessons,
    completedSet,
    reviews,
    myReview,
    avgRating: ratingStats.length ? Math.round(ratingStats[0].avg * 10) / 10 : null,
    ratingCount: ratingStats.length ? ratingStats[0].count : 0,
  });
});

const enrollInCourse = asyncWrapper(async (req, res) => {
  if (req.user.role === userRoles.VIEWER) {
    return res.status(403).render("error", {
      title: "Viewer accounts can't enroll",
      message: "You're on a browsing-only account. Create a student account to enroll in courses.",
    });
  }

  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) {
    return res.status(404).render("error", {
      title: "Course not found",
      message: "That course doesn't exist or may have been removed.",
    });
  }

  const already = await Enrollment.findOne({ user: req.user._id, course: course._id });
  if (!already) {
    await Enrollment.create({ user: req.user._id, course: course._id });
  }

  res.redirect(`/courses/${course._id}`);
});

// A learner checks/unchecks one lesson; progress + completedLessons are
// always recomputed from the real curriculum, never trusted from a form.
const toggleLesson = asyncWrapper(async (req, res) => {
  const { courseId, lessonId } = req.params;

  const enrollment = await Enrollment.findOne({ user: req.user._id, course: courseId });
  if (!enrollment) {
    return res.status(403).render("error", {
      title: "Not enrolled",
      message: "Enroll in this course first to track lesson progress.",
    });
  }

  const totalLessons = await Lesson.countDocuments({ course: courseId });
  const has = enrollment.completedLessonIds.some((id) => String(id) === lessonId);

  if (has) {
    enrollment.completedLessonIds = enrollment.completedLessonIds.filter((id) => String(id) !== lessonId);
  } else {
    enrollment.completedLessonIds.push(lessonId);
  }

  enrollment.completedLessons = enrollment.completedLessonIds.length;
  enrollment.progress = totalLessons > 0 ? Math.round((enrollment.completedLessonIds.length / totalLessons) * 100) : 0;
  enrollment.completedAt = enrollment.progress === 100 ? new Date() : null;

  await enrollment.save();
  res.redirect(`/courses/${courseId}#curriculum`);
});

// One review per learner per course — posting again just updates it.
const submitReview = asyncWrapper(async (req, res) => {
  const { courseId } = req.params;
  const rating = Math.min(5, Math.max(1, Number(req.body.rating) || 0));
  const comment = (req.body.comment || "").trim();

  if (req.user.role === userRoles.VIEWER) {
    return res.status(403).render("error", { title: "Not available", message: "Viewer accounts can't post reviews." });
  }

  const enrolled = await Enrollment.findOne({ user: req.user._id, course: courseId });
  if (!enrolled) {
    return res.status(403).render("error", {
      title: "Enroll first",
      message: "Only learners enrolled in a course can review it.",
    });
  }

  await Review.findOneAndUpdate(
    { user: req.user._id, course: courseId },
    { rating, comment },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );

  res.redirect(`/courses/${courseId}#reviews`);
});

/* ------------------------------- Auth --------------------------------- */

const ALLOWED_SIGNUP_ROLES = [userRoles.USER, userRoles.INSTRUCTOR, userRoles.VIEWER];

const showRegister = (req, res) => {
  res.render("register", {
    title: "Create your account",
    error: null,
    form: { role: userRoles.USER },
  });
};

const register = asyncWrapper(async (req, res) => {
  const { firstName, lastName, email, password, confirmPassword } = req.body;
  const role = ALLOWED_SIGNUP_ROLES.includes(req.body.role) ? req.body.role : userRoles.USER;

  if (password !== confirmPassword) {
    return res.status(400).render("register", {
      title: "Create your account",
      error: "Passwords don't match.",
      form: { firstName, lastName, email, role },
    });
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(400).render("register", {
      title: "Create your account",
      error: "An account with that email already exists.",
      form: { firstName, lastName, email, role },
    });
  }

  try {
    const user = new User({ firstName, lastName, email, password, role });
    await user.save();

    const token = await generateJWT({ id: user._id, role: user.role });
    res.cookie("token", token, COOKIE_OPTIONS);
    res.redirect(role === userRoles.INSTRUCTOR ? "/instructor" : "/dashboard");
  } catch (err) {
    res.status(400).render("register", {
      title: "Create your account",
      error: err.message || "Couldn't create that account — check your details.",
      form: { firstName, lastName, email, role },
    });
  }
});

const showLogin = (req, res) => {
  res.render("login", { title: "Log in", error: null, next: req.query.next || "" });
};

const login = asyncWrapper(async (req, res) => {
  const { email, password } = req.body;
  const next = req.body.next || "";

  const user = await User.findOne({ email });
  const valid = user ? await user.comparePassword(password) : false;

  if (!user || !valid) {
    return res.status(401).render("login", {
      title: "Log in",
      error: "Incorrect email or password.",
      next,
    });
  }

  const token = await generateJWT({ id: user._id, role: user.role });
  res.cookie("token", token, COOKIE_OPTIONS);

  let landing = "/dashboard";
  if (user.role === userRoles.ADMIN) landing = "/admin";
  else if (user.role === userRoles.INSTRUCTOR) landing = "/instructor";

  res.redirect(next && next.startsWith("/") ? next : landing);
});

const logout = (req, res) => {
  res.clearCookie("token");
  res.redirect("/");
};

/* ------------------------------- Profile -------------------------------- */

const showProfile = (req, res) => {
  res.render("profile", {
    title: "My profile",
    error: null,
    passwordError: null,
    success: req.query.saved === "1",
  });
};

const updateProfile = asyncWrapper(async (req, res) => {
  const { firstName, lastName } = req.body;
  try {
    await User.findByIdAndUpdate(req.user._id, { firstName, lastName }, { runValidators: true });
    res.redirect("/profile?saved=1");
  } catch (err) {
    res.status(400).render("profile", {
      title: "My profile",
      error: err.message,
      passwordError: null,
      success: false,
    });
  }
});

const changePassword = asyncWrapper(async (req, res) => {
  const { currentPassword, newPassword, confirmNewPassword } = req.body;
  const user = await User.findById(req.user._id);

  const ok = await user.comparePassword(currentPassword);
  if (!ok) {
    return res.status(400).render("profile", {
      title: "My profile",
      error: null,
      passwordError: "Current password is incorrect.",
      success: false,
    });
  }
  if (newPassword !== confirmNewPassword) {
    return res.status(400).render("profile", {
      title: "My profile",
      error: null,
      passwordError: "New passwords don't match.",
      success: false,
    });
  }

  user.password = newPassword; // re-hashed by the pre("save") hook
  await user.save();
  res.redirect("/profile?saved=1");
});

/* ---------------------------- User dashboard --------------------------- */

const dashboard = asyncWrapper(async (req, res) => {
  if (req.user.role === userRoles.VIEWER) {
    return res.render("dashboard", { title: "My learning", isViewer: true, enrollments: [] });
  }

  const enrollments = await Enrollment.find({ user: req.user._id })
    .populate("course")
    .sort({ createdAt: -1 });

  res.render("dashboard", {
    title: "My learning",
    isViewer: false,
    enrollments: enrollments.filter((e) => e.course),
  });
});

/* -------------------------------- Admin -------------------------------- */

const adminDashboard = asyncWrapper(async (req, res) => {
  const [courseCount, userCount, enrollmentCount] = await Promise.all([
    Course.countDocuments(),
    User.countDocuments(),
    Enrollment.countDocuments(),
  ]);

  res.render("admin/dashboard", { title: "Admin overview", courseCount, userCount, enrollmentCount });
});

const adminCourses = asyncWrapper(async (req, res) => {
  const courses = await Course.find().populate("instructor", "firstName lastName").sort({ _id: -1 });
  res.render("admin/courses", { title: "Manage courses", courses });
});

const showNewCourse = (req, res) => {
  res.render("admin/course-form", {
    title: "Add a course",
    levels,
    course: {},
    error: null,
    formAction: "/admin/courses",
  });
};

const createCourse = asyncWrapper(async (req, res) => {
  const { courseName, description, category, price, level, duration, lessonsNumber } = req.body;
  try {
    await Course.create({
      courseName,
      description,
      category,
      price,
      level,
      duration,
      lessonsNumber: lessonsNumber || 0,
      thumbnail: uploadedThumbnailPath(req) || null,
    });
    res.redirect("/admin/courses");
  } catch (err) {
    res.status(400).render("admin/course-form", {
      title: "Add a course",
      levels,
      course: req.body,
      error: err.message,
      formAction: "/admin/courses",
    });
  }
});

const showEditCourse = asyncWrapper(async (req, res) => {
  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) {
    return res.status(404).render("error", { title: "Course not found", message: "That course doesn't exist." });
  }
  res.render("admin/course-form", {
    title: "Edit course",
    levels,
    course,
    error: null,
    formAction: `/admin/courses/${course._id}/update`,
  });
});

const updateCourse = asyncWrapper(async (req, res) => {
  const { courseId } = req.params;
  const { courseName, description, category, price, level, duration, lessonsNumber } = req.body;
  const thumbnail = uploadedThumbnailPath(req);
  try {
    const update = { courseName, description, category, price, level, duration, lessonsNumber };
    if (thumbnail) update.thumbnail = thumbnail;

    const updated = await Course.findByIdAndUpdate(courseId, update, { new: true, runValidators: true });
    if (!updated) {
      return res.status(404).render("error", { title: "Course not found", message: "That course doesn't exist." });
    }
    res.redirect("/admin/courses");
  } catch (err) {
    res.status(400).render("admin/course-form", {
      title: "Edit course",
      levels,
      course: { ...req.body, _id: courseId },
      error: err.message,
      formAction: `/admin/courses/${courseId}/update`,
    });
  }
});

const deleteCourse = asyncWrapper(async (req, res) => {
  await Course.findByIdAndDelete(req.params.courseId);
  await Lesson.deleteMany({ course: req.params.courseId });
  res.redirect("/admin/courses");
});

const adminUsers = asyncWrapper(async (req, res) => {
  const users = await User.find().select("-password").sort({ _id: -1 });
  res.render("admin/users", { title: "Users", users });
});

const deleteUserAccount = asyncWrapper(async (req, res) => {
  if (String(req.params.userId) === String(req.user._id)) {
    return res.redirect("/admin/users");
  }
  await User.findByIdAndDelete(req.params.userId);
  res.redirect("/admin/users");
});

const ADMIN_ASSIGNABLE_ROLES = [userRoles.USER, userRoles.VIEWER, userRoles.INSTRUCTOR];

const updateUserRole = asyncWrapper(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;

  if (String(userId) === String(req.user._id)) return res.redirect("/admin/users");
  if (!ADMIN_ASSIGNABLE_ROLES.includes(role)) return res.redirect("/admin/users");

  await User.findByIdAndUpdate(userId, { role });
  res.redirect("/admin/users");
});

/* ------------------------- Lesson management (shared) ------------------- */
// Used by both /admin/courses/:id/lessons and /instructor/courses/:id/lessons.
// `basePath` and an already-ownership-checked `course` are supplied by the
// admin/instructor wrapper handlers below.

async function renderLessons(req, res, course, basePath, viewName) {
  const lessons = await Lesson.find({ course: course._id }).sort({ order: 1, createdAt: 1 });
  res.render(viewName, { title: `Lessons — ${course.courseName}`, course, lessons, basePath });
}

async function addLessonFor(req, res, course, redirectTo) {
  const { title, duration, isPreview } = req.body;
  const count = await Lesson.countDocuments({ course: course._id });
  await Lesson.create({
    course: course._id,
    title,
    duration: duration || 0,
    isPreview: isPreview === "on",
    order: count,
  });
  res.redirect(redirectTo);
}

// Keeps every learner's saved progress consistent after a lesson is removed
// from the curriculum (drops it from their checklist, recomputes the %).
async function recomputeEnrollmentsAfterLessonRemoved(courseId, removedLessonId) {
  const totalLessons = await Lesson.countDocuments({ course: courseId });
  const affected = await Enrollment.find({ course: courseId, completedLessonIds: removedLessonId });
  for (const e of affected) {
    e.completedLessonIds = e.completedLessonIds.filter((id) => String(id) !== String(removedLessonId));
    e.completedLessons = e.completedLessonIds.length;
    e.progress = totalLessons > 0 ? Math.round((e.completedLessonIds.length / totalLessons) * 100) : 0;
    await e.save();
  }
}

const adminLessons = asyncWrapper(async (req, res) => {
  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) return res.status(404).render("error", { title: "Course not found", message: "That course doesn't exist." });
  await renderLessons(req, res, course, `/admin/courses/${course._id}`, "admin/lessons");
});

const adminAddLesson = asyncWrapper(async (req, res) => {
  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) return res.status(404).render("error", { title: "Course not found", message: "That course doesn't exist." });
  await addLessonFor(req, res, course, `/admin/courses/${course._id}/lessons`);
});

const adminDeleteLesson = asyncWrapper(async (req, res) => {
  await Lesson.findByIdAndDelete(req.params.lessonId);
  await recomputeEnrollmentsAfterLessonRemoved(req.params.courseId, req.params.lessonId);
  res.redirect(`/admin/courses/${req.params.courseId}/lessons`);
});

/* ------------------------------ Instructor ------------------------------ */

const instructorCourses = asyncWrapper(async (req, res) => {
  const courses = await Course.find({ instructor: req.user._id }).sort({ _id: -1 }).lean();

  const counts = await Enrollment.aggregate([
    { $match: { course: { $in: courses.map((c) => c._id) } } },
    { $group: { _id: "$course", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  const withCounts = courses.map((c) => ({ ...c, studentCount: countById.get(String(c._id)) || 0 }));

  res.render("instructor/courses", { title: "My courses", courses: withCounts });
});

const showNewInstructorCourse = (req, res) => {
  res.render("instructor/course-form", {
    title: "Add a course",
    levels,
    course: {},
    error: null,
    formAction: "/instructor/courses",
  });
};

const createInstructorCourse = asyncWrapper(async (req, res) => {
  const { courseName, description, category, price, level, duration, lessonsNumber } = req.body;
  try {
    await Course.create({
      courseName,
      description,
      category,
      price,
      level,
      duration,
      lessonsNumber: lessonsNumber || 0,
      instructor: req.user._id,
      thumbnail: uploadedThumbnailPath(req) || null,
    });
    res.redirect("/instructor");
  } catch (err) {
    res.status(400).render("instructor/course-form", {
      title: "Add a course",
      levels,
      course: req.body,
      error: err.message,
      formAction: "/instructor/courses",
    });
  }
});

// Shared by every instructor course route: 404 if missing, 403 if it isn't theirs.
async function loadOwnedCourse(req, res) {
  const course = await Course.findById(req.params.courseId).catch(() => null);
  if (!course) {
    res.status(404).render("error", { title: "Course not found", message: "That course doesn't exist." });
    return null;
  }
  if (!course.instructor || course.instructor.toString() !== String(req.user._id)) {
    res.status(403).render("error", { title: "Not your course", message: "You can only manage courses you created." });
    return null;
  }
  return course;
}

const showEditInstructorCourse = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;

  res.render("instructor/course-form", {
    title: "Edit course",
    levels,
    course,
    error: null,
    formAction: `/instructor/courses/${course._id}/update`,
  });
});

const updateInstructorCourse = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;

  const { courseName, description, category, price, level, duration, lessonsNumber } = req.body;
  const thumbnail = uploadedThumbnailPath(req);
  try {
    const update = { courseName, description, category, price, level, duration, lessonsNumber };
    if (thumbnail) update.thumbnail = thumbnail;

    await Course.findByIdAndUpdate(course._id, update, { new: true, runValidators: true });
    res.redirect("/instructor");
  } catch (err) {
    res.status(400).render("instructor/course-form", {
      title: "Edit course",
      levels,
      course: { ...req.body, _id: course._id },
      error: err.message,
      formAction: `/instructor/courses/${course._id}/update`,
    });
  }
});

const deleteInstructorCourse = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;

  await Course.findByIdAndDelete(course._id);
  await Lesson.deleteMany({ course: course._id });
  res.redirect("/instructor");
});

const instructorLessons = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;
  await renderLessons(req, res, course, `/instructor/courses/${course._id}`, "instructor/lessons");
});

const instructorAddLesson = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;
  await addLessonFor(req, res, course, `/instructor/courses/${course._id}/lessons`);
});

const instructorDeleteLesson = asyncWrapper(async (req, res) => {
  const course = await loadOwnedCourse(req, res);
  if (!course) return;
  await Lesson.findByIdAndDelete(req.params.lessonId);
  await recomputeEnrollmentsAfterLessonRemoved(course._id, req.params.lessonId);
  res.redirect(`/instructor/courses/${course._id}/lessons`);
});

module.exports = {
  home,
  courseDetails,
  enrollInCourse,
  toggleLesson,
  submitReview,
  showRegister,
  register,
  showLogin,
  login,
  logout,
  showProfile,
  updateProfile,
  changePassword,
  dashboard,
  adminDashboard,
  adminCourses,
  showNewCourse,
  createCourse,
  showEditCourse,
  updateCourse,
  deleteCourse,
  adminUsers,
  deleteUserAccount,
  updateUserRole,
  adminLessons,
  adminAddLesson,
  adminDeleteLesson,
  instructorCourses,
  showNewInstructorCourse,
  createInstructorCourse,
  showEditInstructorCourse,
  updateInstructorCourse,
  deleteInstructorCourse,
  instructorLessons,
  instructorAddLesson,
  instructorDeleteLesson,
};
