
const express = require("express");

const {
  createQueue,
  getDoctorQueue,
  getMyQueue,
  callNextPatient,
  startConsultation,
  completeQueue,
} = require("../controllers/queue.controller");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// CREATE QUEUE
// POST /api/queue
// ============================================================

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "RECEPTION", "PATIENT"),
  createQueue
);

// ============================================================
// PATIENT - MY QUEUE
// GET /api/queue/my
// ============================================================

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyQueue
);

// ============================================================
// DOCTOR - MY QUEUE
// GET /api/queue/doctor/my
// ============================================================

router.get(
  "/doctor/my",
  authenticate,
  authorizeRoles("DOCTOR"),
  (req, res, next) => {
    const doctorId = req.user?.doctorId;

    if (!doctorId) {
      return res.status(404).json({
        success: false,
        message:
          "Doctor profile not found for the logged-in account.",
      });
    }

    req.params.doctorId = doctorId.toString();

    return getDoctorQueue(req, res, next);
  }
);

// ============================================================
// DOCTOR / STAFF - QUEUE BY DOCTOR ID
// GET /api/queue/doctor/:doctorId
// ============================================================

router.get(
  "/doctor/:doctorId",
  authenticate,
  authorizeRoles(
    "ADMIN",
    "DOCTOR",
    "NURSE",
    "RECEPTION"
  ),
  getDoctorQueue
);

// ============================================================
// DOCTOR - CALL NEXT PATIENT
// PATCH /api/queue/doctor/:doctorId/next
// ============================================================

router.patch(
  "/doctor/:doctorId/next",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR", "NURSE"),
  callNextPatient
);

// ============================================================
// START CONSULTATION
// PATCH /api/queue/:id/start
// ============================================================

router.patch(
  "/:id/start",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR", "NURSE"),
  startConsultation
);

// ============================================================
// COMPLETE QUEUE ENTRY
// PATCH /api/queue/:id/complete
// ============================================================

router.patch(
  "/:id/complete",
  authenticate,
  authorizeRoles("ADMIN", "DOCTOR", "NURSE"),
  completeQueue
);

module.exports = router;
