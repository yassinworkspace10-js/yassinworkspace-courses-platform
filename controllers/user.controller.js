const asyncWrapper = require("../middlewares/asyncWrapper");
const AppError = require("../utils/AppError");
const httpStatusText = require("../utils/httpStatusText");
const generateJWT = require("../utils/generateJWT");
const userRoles = require("../utils/roles");
const User = require("../models/user.model");

const getUsers = asyncWrapper(async (req, res) => {
  const users = await User.find();
  if (!users) {
    throw new AppError(
      500,
      "there's something went wrong",
      httpStatusText.ERROR,
    );
  }
  res.json({ status: httpStatusText.SUCCESS, data: { users } });
});

const getOneUser = asyncWrapper(async (req, res) => {
  let userId = req.params.userId;

  let user = await User.findById(userId);

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  res.json({ status: httpStatusText.SUCCESS, data: { user } });
});

const updateUser = asyncWrapper(async (req, res) => {
  let userId = req.params.userId;

  let user = await User.findByIdAndUpdate(userId, req.body, {
    // new
    new: true,
    runValidators: true,
    //
  });

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  res.json({ status: httpStatusText.SUCCESS, data: { user } });
});

const deleteUser = asyncWrapper(async (req, res) => {
  let userId = req.params.userId;

  let user = await User.findByIdAndDelete(userId);

  if (!user) {
    throw new AppError(404, "user not found", httpStatusText.FAIL);
  }

  res.json({
    status: httpStatusText.SUCCESS,
    data: { message: "user deleted successfully" },
  });
});

const addUser = asyncWrapper(async (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new AppError(400, "email already registered", httpStatusText.FAIL);
  }

  // Public registration can never self-assign a role (e.g. ADMIN) —
  // every account created through this endpoint is a plain USER.
  const newUser = new User({
    firstName,
    lastName,
    email,
    password,
    role: userRoles.USER,
  });

  await newUser.save();

  const token = await generateJWT({ id: newUser._id, role: newUser.role });

  const userSafe = newUser.toObject();
  delete userSafe.password;

  res.status(201).json({
    status: httpStatusText.SUCCESS,
    data: { user: userSafe, token },
  });
});

const login = asyncWrapper(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError(400, "email and password are required", httpStatusText.FAIL);
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw new AppError(401, "invalid email or password", httpStatusText.FAIL);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError(401, "invalid email or password", httpStatusText.FAIL);
  }

  const token = await generateJWT({ id: user._id, role: user.role });

  const userSafe = user.toObject();
  delete userSafe.password;

  res.json({
    status: httpStatusText.SUCCESS,
    data: { user: userSafe, token },
  });
});

module.exports = {
  getUsers,
  getOneUser,
  updateUser,
  deleteUser,
  addUser,
  login,
};
