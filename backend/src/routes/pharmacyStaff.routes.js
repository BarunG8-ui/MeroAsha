const express = require("express");

const {
  createPharmacyStaff,
  getAllPharmacyStaff,
  updatePharmacyStaff,
  updatePharmacyStaffStatus,
} = require("../controllers/pharmacyStaff.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// ADMIN → Create Pharmacy Staff
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createPharmacyStaff
);

// ADMIN → Get all Pharmacy Staff
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getAllPharmacyStaff
);

// ADMIN → Update Pharmacy Staff
router.put(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updatePharmacyStaff
);

// ADMIN → Activate / Deactivate Pharmacy Staff
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updatePharmacyStaffStatus
);

module.exports = router;
