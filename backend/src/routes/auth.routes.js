
const express = require("express");

const {
  register,
  login,
  getCurrentUser
} = require("../controllers/auth.controller");

const {
  authenticate
} = require("../middleware/auth.middleware");

const {
  loginLimiter,
  registerLimiter
} = require("../middleware/authRateLimit.middleware");

const router = express.Router();

// User registration
router.post(
  "/register",
  registerLimiter,
  register
);

// User login
router.post(
  "/login",
  loginLimiter,
  login
);

// Get currently authenticated user
router.get(
  "/me",
  authenticate,
  getCurrentUser
);

module.exports = router;
