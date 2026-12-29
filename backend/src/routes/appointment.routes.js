const express = require("express");

const {
  createAppointment,
  createAppointmentByAdmin,
  getMyAppointments,
  getAppointments,
  getAppointmentById,
  getAvailableSlots,
  cancelMyAppointment,
  rescheduleAppointmentByAdmin,
  updateAppointmentStatus,
  getDoctorAppointments,
} = require("../controllers/appointment.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// PATIENT → BOOK APPOINTMENT
// ============================================================

router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT"),
  createAppointment
);

// ============================================================
// ADMIN → CREATE APPOINTMENT FOR A PATIENT
// ============================================================

router.post(
  "/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  createAppointmentByAdmin
);

// ============================================================
// PATIENT → GET OWN APPOINTMENTS
// ============================================================

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyAppointments
);

// ============================================================
// PATIENT → CHECK AVAILABLE TIME SLOTS
// IMPORTANT: keep this BEFORE /:id
// ============================================================

router.get(
  "/availability",
  authenticate,
  authorizeRoles("PATIENT", "ADMIN"),
  getAvailableSlots
);

// ============================================================
// DOCTOR → GET OWN APPOINTMENTS
// IMPORTANT: keep this BEFORE /:id
// ============================================================

router.get(
  "/doctor/my",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorAppointments
);

// ============================================================
// ADMIN / RECEPTION → GET ALL
// ============================================================

router.get(
  "/",
  authenticate,
  authorizeRoles(
    "ADMIN",
    "RECEPTION"
  ),
  getAppointments
);

// ============================================================
// GET SINGLE APPOINTMENT
// ============================================================

router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "RECEPTION", "DOCTOR", "PATIENT"),
  getAppointmentById
);

// ============================================================
// PATIENT → CANCEL
// ============================================================

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("PATIENT"),
  cancelMyAppointment
);


// ============================================================
// ADMIN → RESCHEDULE APPOINTMENT
// ============================================================

router.patch(
  "/:id/reschedule",
  authenticate,
  authorizeRoles("ADMIN"),
  rescheduleAppointmentByAdmin
);

// ============================================================
// STAFF → UPDATE STATUS
// ============================================================

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles(
    "ADMIN",
    "RECEPTION",
    "DOCTOR"
  ),
  updateAppointmentStatus
);

module.exports = router;