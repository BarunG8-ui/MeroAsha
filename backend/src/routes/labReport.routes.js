const express = require("express");
const router = express.Router();

const controller = require("../controllers/labReport.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

// Patients can view their own finalized reports.
router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  controller.getMyLabReports
);

// Authorized staff can view reports.
router.get(
  "/",
  authenticate,
  authorizeRoles(
    "ADMIN",
    "LAB_STAFF",
    "LAB_ASSISTANT",
    "LAB_TECHNICIAN",
    "PATHOLOGIST",
    "DOCTOR"
  ),
  controller.getLabReports
);

// Technicians create draft reports.
// LAB_STAFF remains temporarily supported.
router.post(
  "/",
  authenticate,
  authorizeRoles("LAB_TECHNICIAN", "LAB_STAFF"),
  controller.createLabReport
);

// Technicians update draft reports.
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("LAB_TECHNICIAN", "LAB_STAFF"),
  controller.updateDraftLabReport
);

// Only pathologists and legacy LAB_STAFF can finalize reports.
// LAB_STAFF access is temporary for backward compatibility.
router.patch(
  "/:id/finalize",
  authenticate,
  authorizeRoles("PATHOLOGIST", "LAB_STAFF"),
  controller.finalizeLabReport
);

module.exports = router;
