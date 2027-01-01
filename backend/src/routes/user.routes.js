const express = require("express");

const {
  getUsers,
  getUserById,
  createPharmacyStaff,
  createBloodBankStaff,
  updateUserStatus,
  updateUserRole
} = require("../controllers/user.controller");

const {
  authenticate
} = require("../middleware/auth.middleware");

const {
  authorizeRoles
} = require("../middleware/role.middleware");

const router = express.Router();

/*
 * Only administrators can manage users.
 */

router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getUsers
);

router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createPharmacyStaff
);

router.post(
  "/blood-bank-staff",
  authenticate,
  authorizeRoles("ADMIN"),
  createBloodBankStaff
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  getUserById
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updateUserStatus
);

router.patch(
  "/:id/role",
  authenticate,
  authorizeRoles("ADMIN"),
  updateUserRole
);

module.exports = router;