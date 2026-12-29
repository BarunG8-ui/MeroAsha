
const express = require("express");

const {
  getAdminDashboard,
} = require("../controllers/adminDashboard.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getAdminDashboard
);

module.exports = router;
