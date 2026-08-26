const express = require("express");
const router = express.Router();
const view = require("../controllers/view.controller");
const { requireAuth, requireAdmin, requireInstructor } = require("../middlewares/pageAuth");
const uploadThumbnail = require("../middlewares/upload");

/* Public */
router.get("/", view.home);
router.get("/courses/:courseId", view.courseDetails);

router.get("/register", view.showRegister);
router.post("/register", view.register);
router.get("/login", view.showLogin);
router.post("/login", view.login);
router.get("/logout", view.logout);

/* Logged-in users (any role) */
router.post("/courses/:courseId/enroll", requireAuth, view.enrollInCourse);
router.post("/courses/:courseId/lessons/:lessonId/toggle", requireAuth, view.toggleLesson);
router.post("/courses/:courseId/reviews", requireAuth, view.submitReview);
router.get("/dashboard", requireAuth, view.dashboard);
router.get("/profile", requireAuth, view.showProfile);
router.post("/profile", requireAuth, view.updateProfile);
router.post("/profile/password", requireAuth, view.changePassword);

/* Instructor only */
router.get("/instructor", requireInstructor, view.instructorCourses);
router.get("/instructor/courses/new", requireInstructor, view.showNewInstructorCourse);
router.post("/instructor/courses", requireInstructor, uploadThumbnail.single("thumbnail"), view.createInstructorCourse);
router.get("/instructor/courses/:courseId/edit", requireInstructor, view.showEditInstructorCourse);
router.post("/instructor/courses/:courseId/update", requireInstructor, uploadThumbnail.single("thumbnail"), view.updateInstructorCourse);
router.post("/instructor/courses/:courseId/delete", requireInstructor, view.deleteInstructorCourse);
router.get("/instructor/courses/:courseId/lessons", requireInstructor, view.instructorLessons);
router.post("/instructor/courses/:courseId/lessons", requireInstructor, view.instructorAddLesson);
router.post("/instructor/courses/:courseId/lessons/:lessonId/delete", requireInstructor, view.instructorDeleteLesson);

/* Admin only */
router.get("/admin", requireAdmin, view.adminDashboard);
router.get("/admin/courses", requireAdmin, view.adminCourses);
router.get("/admin/courses/new", requireAdmin, view.showNewCourse);
router.post("/admin/courses", requireAdmin, uploadThumbnail.single("thumbnail"), view.createCourse);
router.get("/admin/courses/:courseId/edit", requireAdmin, view.showEditCourse);
router.post("/admin/courses/:courseId/update", requireAdmin, uploadThumbnail.single("thumbnail"), view.updateCourse);
router.post("/admin/courses/:courseId/delete", requireAdmin, view.deleteCourse);
router.get("/admin/courses/:courseId/lessons", requireAdmin, view.adminLessons);
router.post("/admin/courses/:courseId/lessons", requireAdmin, view.adminAddLesson);
router.post("/admin/courses/:courseId/lessons/:lessonId/delete", requireAdmin, view.adminDeleteLesson);
router.get("/admin/users", requireAdmin, view.adminUsers);
router.post("/admin/users/:userId/role", requireAdmin, view.updateUserRole);
router.post("/admin/users/:userId/delete", requireAdmin, view.deleteUserAccount);

module.exports = router;
