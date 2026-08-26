const express = require("express");
const routerCourses = express.Router();
const controllersCourses = require("../controllers/course.controller");
const authHandler = require("../middlewares/authHandler");
const allowedTo = require("../middlewares/allowedTo");
const userRoles = require("../utils/roles");

routerCourses
  .route("/:userId/courses/:courseId")
  .post(authHandler, controllersCourses.enrollCourse);

routerCourses
  .route("/")
  .get(controllersCourses.getCourses)
  .post(
    authHandler,
    allowedTo(userRoles.ADMIN, userRoles.INSTRUCTOR),
    controllersCourses.addCourse,
  );

routerCourses
  .route("/:courseId")
  .patch(
    authHandler,
    allowedTo(userRoles.ADMIN, userRoles.INSTRUCTOR),
    controllersCourses.updateCourse,
  )
  .delete(
    authHandler,
    allowedTo(userRoles.ADMIN, userRoles.INSTRUCTOR),
    controllersCourses.deleteCourse,
  );
module.exports = routerCourses;
