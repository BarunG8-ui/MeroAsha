
const express = require("express");
const router = express.Router();

const {
  createBloodSupply,
  getBloodSupplies,
  getBloodSupplyById,
  cancelBloodSupply,
  dispatchBloodSupply,
} = require("../controllers/bloodSupply.controller");

const authenticate = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

// All supply management operations require authentication.
router.use(authenticate);

// Admin and Blood Bank Staff can manage supply orders.
router.use(
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF")
);

// Create supply order.
router.post("/", createBloodSupply);

// List and search supply orders.
router.get("/", getBloodSupplies);

// Mark an ordered supply as dispatched.
router.patch("/:id/dispatch", dispatchBloodSupply);

// Get supply order details.
router.get("/:id", getBloodSupplyById);

// Cancel eligible supply order.
router.patch("/:id/cancel", cancelBloodSupply);

module.exports = router;
