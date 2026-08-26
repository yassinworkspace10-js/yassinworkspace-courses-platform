// Like asyncWrapper, but for the browser-facing (EJS) routes: on failure it
// renders a friendly HTML error page instead of the API's JSON error shape.
module.exports = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch((err) => {
      console.error(err);
      res.status(err.statusCode || 500).render("error", {
        title: "Something went wrong",
        message: err.message || "Unexpected error — please try again.",
      });
    });
  };
};
