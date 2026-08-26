const asyncWrapper = require("../middlewares/asyncWrapper");
const AppError = require("../utils/AppError");
const httpStatusText = require("../utils/httpStatusText");

const User = require("../models/user.model");
const Course = require("../models/course.model");
const Enrollment = require("../models/enrollment.model");

// Enroll user in course
const enrollCourse = asyncWrapper(async (req, res) => {
  const { userId, courseId } = req.body;

  // Check user
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  // Check course
  const course = await Course.findById(courseId);

  if (!course) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  // Check if already enrolled
  const existingEnrollment = await Enrollment.findOne({
    user: userId,
    course: courseId,
  });

  if (existingEnrollment) {
    throw new AppError(
      400,
      "user already enrolled in this course",
      httpStatusText.FAIL,
    );
  }

  // Create enrollment
  const enrollment = await Enrollment.create({
    user: userId,
    course: courseId,
  });

  res.status(201).json({
    status: httpStatusText.SUCCESS,
    message: "user enrolled in the course successfully",
    data: {
      enrollment,
    },
  });
});

// Get one enrollment
const getEnrollment = asyncWrapper(async (req, res) => {
  const { enrollmentId } = req.params;

  const enrollment = await Enrollment.findById(enrollmentId)
    .populate("user")
    .populate("course");

  if (!enrollment) {
    throw new AppError(404, "enrollment not found", httpStatusText.FAIL);
  }

  res.json({
    status: httpStatusText.SUCCESS,
    data: {
      enrollment,
    },
  });
});

// Get all courses enrolled by a user
const getUserCourses = asyncWrapper(async (req, res) => {
  const { userId } = req.params;

  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  const enrollments = await Enrollment.find({
    user: userId,
  }).populate("course");

  res.json({
    status: httpStatusText.SUCCESS,
    data: {
      enrollments,
    },
  });
});

// Get all students enrolled in a course
const getCourseStudents = asyncWrapper(async (req, res) => {
  const { courseId } = req.params;

  const course = await Course.findById(courseId);

  if (!course) {
    throw new AppError(404, "course not found", httpStatusText.FAIL);
  }

  const enrollments = await Enrollment.find({
    course: courseId,
  }).populate("user");

  res.json({
    status: httpStatusText.SUCCESS,
    data: {
      enrollments,
    },
  });
});

// Update progress
const updateProgress = asyncWrapper(async (req, res) => {
  const { enrollmentId } = req.params;

  const { progress, completedLessons } = req.body;

  const enrollment = await Enrollment.findById(enrollmentId);

  if (!enrollment) {
    throw new AppError(404, "enrollment not found", httpStatusText.FAIL);
  }

  if (progress !== undefined) {
    enrollment.progress = progress;
  }

  if (completedLessons !== undefined) {
    enrollment.completedLessons = completedLessons;
  }

  if (enrollment.progress === 100) {
    enrollment.completedAt = new Date();
  }

  await enrollment.save();

  res.json({
    status: httpStatusText.SUCCESS,
    message: "progress updated successfully",
    data: {
      enrollment,
    },
  });
});

// Unenroll user
const unenrollCourse = asyncWrapper(async (req, res) => {
  const { enrollmentId } = req.params;

  const enrollment = await Enrollment.findByIdAndDelete(enrollmentId);

  if (!enrollment) {
    throw new AppError(404, "enrollment not found", httpStatusText.FAIL);
  }

  res.json({
    status: httpStatusText.SUCCESS,
    message: "user unenrolled from course successfully",
  });
});

module.exports = {
  enrollCourse,
  getEnrollment,
  getUserCourses,
  getCourseStudents,
  updateProgress,
  unenrollCourse,
};
