
const express = require("express");

const {
  getActivePrescriptions,
  dispensePrescription,
  checkoutOTC,
  getPharmacyTransactionById,
  getPharmacyInvoices,
  getMyPharmacyHistory,
} = require("../controllers/pharmacy.controller");

const {
  getPharmacyAnalytics,
} = require("../controllers/pharmacyAnalytics.controller");
const {
  getPharmacySalesReport,
} = require("../controllers/pharmacyReport.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// ============================================================
// PHARMACY STAFF
// ============================================================

// View prescriptions waiting for dispensing
router.get(
  "/prescriptions",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  getActivePrescriptions
);

// Dispense a prescription
router.post(
  "/dispense",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  dispensePrescription
);

// Complete an OTC pharmacy POS sale
router.post(
  "/checkout",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  checkoutOTC
);

// View and search pharmacy invoices
router.get(
  "/invoices",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  getPharmacyInvoices
);

// View a pharmacy transaction
router.get(
  "/transactions/:id",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN", "PATIENT"),
  getPharmacyTransactionById
);

// Pharmacy sales analytics
router.get(
  "/analytics",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  getPharmacyAnalytics
);

// Pharmacy sales report
router.get(
  "/reports/sales",
  authenticate,
  authorizeRoles("PHARMACIST", "PHARMACY_RECEPTIONIST", "ADMIN"),
  getPharmacySalesReport
);

// ============================================================
// PATIENT
// ============================================================

// Patient views pharmacy history
router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyPharmacyHistory
);

module.exports = router;
