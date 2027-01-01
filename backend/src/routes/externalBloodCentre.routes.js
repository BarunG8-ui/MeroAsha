const express = require("express");
const router = express.Router();

const {
  createExternalBloodCentre,
  getExternalBloodCentres,
  getExternalBloodCentreById,
  updateExternalBloodCentre,
  verifyExternalBloodCentre,
  updateExternalBloodCentreStatus,
} = require("../controllers/externalBloodCentre.controller");

const authenticate = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

// All routes require authentication.
router.use(authenticate);

// --------------------------------------------------
// READ OPERATIONS
// ADMIN and BLOOD_BANK_STAFF can view centres.
// --------------------------------------------------

router.get(
  "/",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getExternalBloodCentres
);

router.get(
  "/:id",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getExternalBloodCentreById
);

// --------------------------------------------------
// ADMIN-ONLY OPERATIONS
// --------------------------------------------------

router.post(
  "/",
  authorizeRoles("ADMIN"),
  createExternalBloodCentre
);

router.patch(
  "/:id",
  authorizeRoles("ADMIN"),
  updateExternalBloodCentre
);

router.patch(
  "/:id/verification",
  authorizeRoles("ADMIN"),
  verifyExternalBloodCentre
);

router.patch(
  "/:id/status",
  authorizeRoles("ADMIN"),
  updateExternalBloodCentreStatus
);

module.exports = router;
