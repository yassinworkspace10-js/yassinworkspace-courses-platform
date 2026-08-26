const mongoose = require("mongoose");
const levels = require("../utils/levels");
const courseSchema = new mongoose.Schema({
  courseName: {
    type: String,
    required: true,
    minlength: 4,
    maxlength: 100,
    trim: true,
  },

  description: {
    type: String,
    required: true,
    minlength: 20,
    maxlength: 1000,
    trim: true,
  },

  category: {
    type: String,
    required: true,
    trim: true,
  },

  price: {
    type: Number,
    required: true,
    min: 0,
  },

  level: {
    type: String,
    enum: [levels.BEG, levels.INTER, levels.ADV],
    default: levels.BEG,
  },

  duration: {
    type: Number,
    required: true,
    min: 1,
  },

  lessonsNumber: {
    type: Number,
    default: 0,
    min: 0,
  },

  // Which INSTRUCTOR owns this course (null/undefined for courses an ADMIN
  // created directly). Used to scope the instructor panel to "their" courses.
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },

  thumbnail: {
    type: String,
    default: null,
  },
});

module.exports = mongoose.model("Course", courseSchema);
