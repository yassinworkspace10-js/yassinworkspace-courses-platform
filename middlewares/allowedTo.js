const AppError = require("../utils/AppError");
const httpStatusText = require("../utils/httpStatusText");

module.exports = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.verfiy.role)) {
      throw new AppError(401, "unauthroized", httpStatusText.FAIL);
    }
    next();
  };
};
