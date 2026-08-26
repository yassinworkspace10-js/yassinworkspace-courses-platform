const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const dns = require("dns");
const httpStatusText = require("./utils/httpStatusText");
const routerUsers = require("./routes/users.routes");
const routerCourses = require("./routes/courses.routes");
const routerEnrollments = require("./routes/enrollment.routes");
const routerViews = require("./routes/views.routes");
const { attachUser } = require("./middlewares/pageAuth");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const requiredEnvVars = ["PORT", "MONGO_DB_URI", "JWT_SECRET_KEY"];
const missingEnvVars = requiredEnvVars.filter((key) => !process.env[key]);
if (missingEnvVars.length > 0) {
  console.error(
    `Missing required environment variable(s): ${missingEnvVars.join(", ")}. Check your .env file.`,
  );
  process.exit(1);
}

const app = express();

app.use(cors());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(express.static(path.join(__dirname, "public")));

// View (EJS) engine for the browser-facing site
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use("/api/courses", routerCourses);
app.use("/api/users", routerUsers);
app.use("/api/enrollments", routerEnrollments);

// Browser-facing pages (home, auth, admin panel) — comes after the /api
// routes so it never intercepts API calls, and attachUser runs only here so
// API clients keep using plain Authorization headers untouched.
app.use(attachUser, routerViews);

mongoose
  .connect(process.env.MONGO_DB_URI)
  .then(() => console.log("connected to MongoDB"))
  .catch((err) => console.log("MongoDB connection error:", err.message));

app.use((req, res) => {
  if (req.path.startsWith("/api")) {
    return res.status(404).json({
      status: httpStatusText.ERROR,
      message: "Page not found",
    });
  }
  res.status(404).render("error", {
    title: "Page not found",
    message: "That page doesn't exist.",
  });
});

app.use((err, req, res, next) => {
  if (req.path.startsWith("/api")) {
    return res.status(err.statusCode || 500).json({
      status: err.statusText || httpStatusText.ERROR,
      message: err.message,
    });
  }
  res.status(err.statusCode || 500).render("error", {
    title: "Something went wrong",
    message: err.message || "Unexpected error — please try again.",
  });
});

app.listen(process.env.PORT, () => {
  console.log(`app listening in http://localhost:${process.env.PORT}`);
});
