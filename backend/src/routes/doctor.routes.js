
const express = require("express");

const {
  createDoctor,
  updateDoctor,
  getDoctors,
  getDoctorById,
  getDoctorsByDepartment,
  updateDoctorStatus,
} = require("../controllers/doctor.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// ADMIN → CREATE DOCTOR
// ============================================================

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createDoctor
);

// ============================================================
// GET ALL DOCTORS
// ============================================================

router.get(
  "/",
  authenticate,
  getDoctors
);

// ============================================================
// GET DOCTORS BY DEPARTMENT
// IMPORTANT: Keep this BEFORE /:id
// ============================================================

router.get(
  "/department/:departmentId",
  authenticate,
  getDoctorsByDepartment
);

// ============================================================
// ADMIN → UPDATE DOCTOR PROFILE
// ============================================================

router.put(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateDoctor
);

// ============================================================
// ADMIN → UPDATE DOCTOR STATUS
// ============================================================

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updateDoctorStatus
);

// ============================================================
// GET SINGLE DOCTOR
// ============================================================

router.get(
  "/:id",
  authenticate,
  getDoctorById
);

module.exports = router;
