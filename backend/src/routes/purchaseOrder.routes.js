const express = require("express");

const {
  createPurchaseOrder,
  getPurchaseOrders,
  getPurchaseOrderById,
  updatePurchaseOrder,
  placePurchaseOrder,
  cancelPurchaseOrder,
  receivePurchaseOrder,
} = require("../controllers/purchaseOrder.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// View purchase orders
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST", "PHARMACY_RECEPTIONIST"),
  getPurchaseOrders
);

// View a single purchase order
router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST", "PHARMACY_RECEPTIONIST"),
  getPurchaseOrderById
);

// Create purchase order
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  createPurchaseOrder
);

// Edit draft purchase order
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  updatePurchaseOrder
);

// Place purchase order
router.patch(
  "/:id/place",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  placePurchaseOrder
);

// Receive delivered medicines and update inventory
router.post(
  "/:id/receive",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  receivePurchaseOrder
);

// Cancel purchase order
router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("ADMIN", "PHARMACIST"),
  cancelPurchaseOrder
);

module.exports = router;
