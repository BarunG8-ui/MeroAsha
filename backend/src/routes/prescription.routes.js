
const express = require("express");

const {
  createPrescription,
  getMyPrescriptions,
  getDoctorPrescriptions,
  getPrescriptionById,
  cancelPrescription,
} = require("../controllers/prescription.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// DOCTOR - CREATE PRESCRIPTION
// POST /api/prescriptions
// ============================================================

router.post(
  "/",
  authenticate,
  authorizeRoles("DOCTOR"),
  createPrescription
);

// ============================================================
// PATIENT - VIEW OWN PRESCRIPTIONS
// GET /api/prescriptions/my
// ============================================================

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyPrescriptions
);

// ============================================================
// DOCTOR - VIEW OWN PRESCRIPTIONS
// GET /api/prescriptions/doctor/my
// Keep this route before "/:id".
// ============================================================

router.get(
  "/doctor/my",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorPrescriptions
);

// ============================================================
// VIEW INDIVIDUAL PRESCRIPTION
// GET /api/prescriptions/:id
// ============================================================

router.get(
  "/:id",
  authenticate,
  authorizeRoles(
    "PATIENT",
    "DOCTOR",
    "PHARMACIST",
    "PHARMACY_RECEPTIONIST",
    "ADMIN"
  ),
  getPrescriptionById
);

// ============================================================
// DOCTOR / ADMIN - CANCEL PRESCRIPTION
// PATCH /api/prescriptions/:id/cancel
// ============================================================

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("DOCTOR", "ADMIN"),
  cancelPrescription
);

module.exports = router;
