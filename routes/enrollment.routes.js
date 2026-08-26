const express = require("express");

const routerEnrollments = express.Router();

const controllersEnrollment = require("../controllers/enrollment.controller");

// Create enrollment
routerEnrollments.route("/").post(controllersEnrollment.enrollCourse);

// User's enrolled courses
routerEnrollments
  .route("/user/:userId/courses")
  .get(controllersEnrollment.getUserCourses);

// Course's enrolled students
routerEnrollments
  .route("/course/:courseId/students")
  .get(controllersEnrollment.getCourseStudents);

// One enrollment
routerEnrollments
  .route("/:enrollmentId")
  .get(controllersEnrollment.getEnrollment)
  .patch(controllersEnrollment.updateProgress)
  .delete(controllersEnrollment.unenrollCourse);

module.exports = routerEnrollments;
