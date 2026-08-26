const mongoose = require("mongoose");
const validator = require("validator");
const bcrypt = require("bcryptjs");
const userRoles = require("../utils/roles");

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: true,
    minLength: 3,
    maxLength: 12,
  },

  lastName: {
    type: String,
    required: true,
    minLength: 4,
    maxLength: 12,
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    validate: validator.isEmail,
  },

  password: {
    type: String,
    required: true,
    minLength: 4,
  },

  enrolledCourses: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
    },
  ],

  role: {
    type: String,
    enum: [userRoles.USER, userRoles.ADMIN, userRoles.INSTRUCTOR, userRoles.VIEWER],
    default: userRoles.USER,
  },

  avatar: {
    type: String,
    default: null,
  },
});

// Hash the password whenever it's set/changed, never store it in plain text.
// (Your mongoose/kareem version only supports promise-based hooks — no
// `next` callback is passed to `pre` middleware, so this must not use one.)
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// Compare a plain-text password against the stored hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
