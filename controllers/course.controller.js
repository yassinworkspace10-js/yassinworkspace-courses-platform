const asyncWrapper = require("../middlewares/asyncWrapper");
const AppError = require("../utils/AppError");
const httpStatusText = require("../utils/httpStatusText");
const userRoles = require("../utils/roles");

const Course = require("../models/course.model");
const User = require("../models/user.model");
// new
const enrollCourse = asyncWrapper(async (req, res) => {
  const { userId, courseId } = req.params;

  const course = await Course.findById(courseId);

  if (!course) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  const alreadyEnrolled = user.enrolledCourses.some(
    (id) => id.toString() === courseId,
  );

  if (alreadyEnrolled) {
    throw new AppError(
      400,
      "user already enrolled in this course",
      httpStatusText.FAIL,
    );
  }

  user.enrolledCourses.push(courseId);

  await user.save();

  res.status(200).json({
    status: httpStatusText.SUCCESS,
    message: "user enrolled in the course successfully",
    data: {
      user,
    },
  });
});
//
const addCourse = asyncWrapper(async (req, res) => {
  const courseData = { ...req.body };

  // An INSTRUCTOR always owns the course they create; only an ADMIN may
  // leave it unowned (or, if they choose, hand it to a specific instructor).
  if (req.verfiy.role === userRoles.INSTRUCTOR) {
    courseData.instructor = req.verfiy.id;
  }

  const newCourse = await Course.create(courseData);

  res.status(201).json({
    status: httpStatusText.SUCCESS,
    data: {
      course: newCourse,
    },
  });
});
const getCourses = asyncWrapper(async (req, res) => {
  const courses = await Course.find();
  res.json({ status: httpStatusText.SUCCESS, data: { courses } });
});
const updateCourse = asyncWrapper(async (req, res) => {
  const courseId = req.params.courseId;
  if (!courseId) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  const course = await Course.findById(courseId);
  if (!course) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  // An INSTRUCTOR may only edit their own courses; ADMIN can edit any.
  if (
    req.verfiy.role === userRoles.INSTRUCTOR &&
    (!course.instructor || course.instructor.toString() !== req.verfiy.id)
  ) {
    throw new AppError(403, "you don't own this course", httpStatusText.FAIL);
  }

  const body = { ...req.body };
  if (req.verfiy.role === userRoles.INSTRUCTOR) {
    delete body.instructor; // instructors can't reassign ownership
  }

  const updatedCourse = await Course.findByIdAndUpdate(courseId, body, {
    new: true,
    runValidators: true,
  });
  res.json({ status: httpStatusText.SUCCESS, data: { updatedCourse } });
});
const deleteCourse = asyncWrapper(async (req, res) => {
  const courseId = req.params.courseId;

  const course = await Course.findById(courseId);
  if (!course) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  if (
    req.verfiy.role === userRoles.INSTRUCTOR &&
    (!course.instructor || course.instructor.toString() !== req.verfiy.id)
  ) {
    throw new AppError(403, "you don't own this course", httpStatusText.FAIL);
  }

  await Course.findByIdAndDelete(courseId);
  res.json({
    status: httpStatusText.SUCCESS,
    data: { message: "course deleted successfully" },
  });
});
module.exports = {
  enrollCourse,
  addCourse,
  getCourses,
  updateCourse,
  deleteCourse,
};
