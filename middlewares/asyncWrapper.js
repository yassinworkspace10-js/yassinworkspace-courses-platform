const httpStatusText = require("../utils/httpStatusText");

module.exports = (func) => {
  return (req, res, next) => {
    func(req, res, next).catch((err) => {
      next({ status: httpStatusText.ERROR, message: err.message });
    });
  };
};
