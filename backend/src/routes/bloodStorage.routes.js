const express = require("express");

const {
  createBloodStorage,
  getBloodStorages,
  getBloodStorageById,
  recordBloodTemperature,
  getBloodTemperatureHistory,
  getBloodTemperatureExcursions,
  resolveBloodTemperatureExcursion,
} = require("../controllers/bloodStorage.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

router.use(authenticate);

// Excursion investigation
router.get(
  "/excursions",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getBloodTemperatureExcursions
);

// Storage equipment management
router.post(
  "/",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  createBloodStorage
);

router.get(
  "/",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getBloodStorages
);

router.get(
  "/:id",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getBloodStorageById
);

// Temperature monitoring
router.post(
  "/:id/temperature",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  recordBloodTemperature
);

router.get(
  "/:id/temperature-history",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  getBloodTemperatureHistory
);

router.patch(
  "/excursions/:id/resolve",
  authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"),
  resolveBloodTemperatureExcursion
);

module.exports = router;