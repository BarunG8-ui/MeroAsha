
const express = require("express");

const {
  createBloodRequest,
  createDoctorBloodRequisition,
  getMyDoctorBloodRequisitions,
  getDoctorBloodRequisitionById,
  getBloodRequests,
  getMyBloodRequests,
  getBloodRequestById,
  updateBloodRequestStatus,
} = require("../controllers/bloodRequest.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// DOCTOR BLOOD REQUISITIONS
// ============================================================

// Doctor submits a clinical blood requisition
router.post(
  "/doctor",
  authenticate,
  authorizeRoles("DOCTOR"),
  createDoctorBloodRequisition
);

// Doctor views their own requisition history
router.get(
  "/doctor/my",
  authenticate,
  authorizeRoles("DOCTOR"),
  getMyDoctorBloodRequisitions
);

// Doctor views one of their own requisitions
router.get(
  "/doctor/:id",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorBloodRequisitionById
);

// ============================================================
// PATIENT BLOOD REQUESTS
// ============================================================

// Patient creates a blood request
router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT"),
  createBloodRequest
);

// Patient views their own blood requests
router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyBloodRequests
);

// ============================================================
// BLOOD BANK STAFF / ADMIN
// ============================================================

// Staff and administrators view all requests
router.get(
  "/",
  authenticate,
  authorizeRoles("BLOOD_BANK_STAFF", "ADMIN"),
  getBloodRequests
);

// View a specific request
router.get(
  "/:id",
  authenticate,
  authorizeRoles(
    "PATIENT",
    "BLOOD_BANK_STAFF",
    "ADMIN"
  ),
  getBloodRequestById
);

// Update request status
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles(
    "BLOOD_BANK_STAFF",
    "ADMIN"
  ),
  updateBloodRequestStatus
);

module.exports = router;
