const express = require("express");

const {
  verifyBloodUnit,
  releaseBloodUnit,
  assignBloodUnitStorage,
  transferBloodUnitStorage,
} = require("../controllers/bloodUnit.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

router.use(authenticate);

// Laboratory technician records verification findings.
router.patch(
  "/:id/verify",
  authorizeRoles("LAB_TECHNICIAN"),
  verifyBloodUnit
);

router.patch(
  "/:id/release",
  authorizeRoles("PATHOLOGIST"),
  releaseBloodUnit
);

// Assign an available blood unit to storage equipment.
router.patch(
  "/:id/storage",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  assignBloodUnitStorage
);

// Transfer an assigned blood unit to another storage equipment.
router.patch(
  "/:id/storage/transfer",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  transferBloodUnitStorage
);

module.exports = router;