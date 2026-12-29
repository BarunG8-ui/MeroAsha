
const express = require("express");

const {
  getHospitalReports,
} = require("../controllers/adminReports.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// GET: Fetch hospital reports (Admin only)
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getHospitalReports
);

module.exports = router;
