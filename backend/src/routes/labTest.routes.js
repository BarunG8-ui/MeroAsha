const express = require("express");
const router = express.Router();

const labTestController = require("../controllers/labTest.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

// GET: Retrieve all active lab tests
router.get(
  "/active",
  authenticate,
  labTestController.getActiveLabTests
);

// GET: Retrieve all lab tests
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN", "LAB_STAFF", "DOCTOR"),
  labTestController.getAllLabTests
);

// GET: Retrieve a lab test by ID
router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN", "LAB_STAFF", "DOCTOR"),
  labTestController.getLabTestById
);

// POST: Create a new lab test (Admin only)
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  labTestController.createLabTest
);

// PATCH: Update a lab test (Admin only)
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  labTestController.updateLabTest
);

// PATCH: Deactivate a lab test (Admin only)
router.patch(
  "/:id/deactivate",
  authenticate,
  authorizeRoles("ADMIN"),
  labTestController.deactivateLabTest
);

module.exports = router;