const jwt = require("jsonwebtoken");
const User = require("../models/user.model");
const userRoles = require("../utils/roles");

// Reads the JWT from the browser cookie (set at /login or /register) and, if
// valid, attaches the logged-in user to req.user + res.locals.user so every
// EJS view can render nav links / conditional UI without extra queries.
const attachUser = async (req, res, next) => {
  res.locals.user = null;
  req.user = null;

  const token = req.cookies && req.cookies.token;
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    const user = await User.findById(decoded.id).select("-password");
    if (user) {
      req.user = user;
      res.locals.user = user;
    }
  } catch (err) {
    // invalid/expired token — treat as logged out
  }

  next();
};

// Blocks a page route unless attachUser found a logged-in user
const requireAuth = (req, res, next) => {
  if (!req.user) {
    return res.redirect("/login?next=" + encodeURIComponent(req.originalUrl));
  }
  next();
};

// Generic role gate: requireRole(userRoles.ADMIN, userRoles.INSTRUCTOR)
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.redirect("/login?next=" + encodeURIComponent(req.originalUrl));
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).render("error", {
        title: "Access denied",
        message: "Your account type doesn't have access to this page.",
      });
    }
    next();
  };
};

// Blocks a page route unless the logged-in user is an ADMIN
const requireAdmin = requireRole(userRoles.ADMIN);

// Blocks a page route unless the logged-in user is an INSTRUCTOR
const requireInstructor = requireRole(userRoles.INSTRUCTOR);

module.exports = { attachUser, requireAuth, requireRole, requireAdmin, requireInstructor };
