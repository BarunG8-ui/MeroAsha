const express = require("express");

const {
  createPatient,
  getMyPatientProfile,
  updateMyPatientProfile,
  getPatientDashboard,
  getPatients,
  createPatientByAdmin,
  getAllPatients,
  updatePatient,
  updatePatientStatus
} = require("../controllers/patient.controller");

const {
  authenticate
} = require("../middleware/auth.middleware");

const {
  authorizeRoles
} = require("../middleware/role.middleware");

const router = express.Router();

// ==========================================
// GET ACTIVE PATIENTS
// GET /api/patients
// ==========================================
router.get(
  "/",
  authenticate,
  authorizeRoles("DOCTOR", "ADMIN"),
  getPatients
);

// ==========================================
// CREATE PATIENT PROFILE
// POST /api/patients
// ==========================================
router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT"),
  createPatient
);

// ==========================================
// GET MY PATIENT PROFILE
// GET /api/patients/me
// ==========================================
router.get(
  "/me",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyPatientProfile
);

// ==========================================
// UPDATE MY PATIENT PROFILE
// PATCH /api/patients/me
// ==========================================
router.patch(
  "/me",
  authenticate,
  authorizeRoles("PATIENT"),
  updateMyPatientProfile
);

// ==========================================
// PATIENT DASHBOARD
// GET /api/patients/dashboard
// ==========================================
router.get(
  "/dashboard",
  authenticate,
  authorizeRoles("PATIENT"),
  getPatientDashboard
);


// ==========================================
// ADMIN: CREATE PATIENT ACCOUNT
// POST /api/patients/admin
// ==========================================
router.post(
  "/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  createPatientByAdmin
);

// ==========================================
// ADMIN: GET ALL PATIENTS
// GET /api/patients/admin
// ==========================================
router.get(
  "/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  getAllPatients
);

// ==========================================
// ADMIN: UPDATE PATIENT
// PUT /api/patients/admin/:id
// ==========================================
router.put(
  "/admin/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updatePatient
);

// ==========================================
// ADMIN: ACTIVATE / DEACTIVATE PATIENT
// PATCH /api/patients/admin/:id/status
// ==========================================
router.patch(
  "/admin/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updatePatientStatus
);

module.exports = router;