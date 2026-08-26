const express = require("express");
const routerUsers = express.Router();
const controllersUser = require("../controllers/user.controller");

routerUsers
  .route("/")
  .get(controllersUser.getUsers)
  .post(controllersUser.addUser);

routerUsers.route("/login").post(controllersUser.login);

routerUsers
  .route("/:userId")
  .get(controllersUser.getOneUser)
  .patch(controllersUser.updateUser)
  .delete(controllersUser.deleteUser);
  
module.exports = routerUsers;
