
const express = require("express");

const {
  createConsultation,
  getConsultationById,
  getConsultationByAppointment,
  updateConsultation,
  completeConsultation,
  getPatientConsultations,
} = require("../controllers/consultation.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getPatientConsultations
);

router.get(
  "/by-appointment/:appointmentId",
  authenticate,
  getConsultationByAppointment
);

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR"),
  createConsultation
);

router.get(
  "/:id",
  authenticate,
  getConsultationById
);

router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR"),
  updateConsultation
);

router.patch(
  "/:id/complete",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR"),
  completeConsultation
);

module.exports = router;
