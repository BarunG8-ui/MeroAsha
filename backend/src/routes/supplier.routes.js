const express = require("express");

const {
  createSupplier,
  getSuppliers,
  updateSupplier,
  updateSupplierStatus,
} = require("../controllers/supplier.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// Create supplier
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  createSupplier
);

// Get suppliers
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST", "PHARMACY_RECEPTIONIST"),
  getSuppliers
);

// Update supplier
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  updateSupplier
);

// Activate / deactivate supplier
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updateSupplierStatus
);

module.exports = router;
