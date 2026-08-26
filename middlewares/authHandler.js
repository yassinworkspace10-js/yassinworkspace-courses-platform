const jwt = require("jsonwebtoken");
const httpStatusText = require("../utils/httpStatusText");
const AppError = require("../utils/AppError.js");

const authHandler = (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader) {
    throw new AppError(401, "token required", httpStatusText.ERROR);
  }
  const token = authHeader.split(" ")[1];

  try {
    const verfiy = jwt.verify(token, process.env.JWT_SECRET_KEY);
    req.verfiy = verfiy;
    next();
  } catch (err) {
    throw new AppError(401, "token invalid", httpStatusText.ERROR);
  }
};

module.exports = authHandler;
