const express = require("express");

const {
  createNurse,
  getMyNurseProfile,
  getAllNurses,
  updateNurse,
  updateNurseStatus,
} = require("../controllers/nurse.controller");

const {
  getDepartmentPatients,
  getDepartmentPatientMedicalRecord,
} = require("../controllers/nursePatientRecords.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

// NURSE → Own profile
router.get(
  "/me",
  authenticate,
  authorizeRoles("NURSE"),
  getMyNurseProfile
);

// NURSE → Patients in assigned department
router.get(
  "/patients",
  authenticate,
  authorizeRoles("NURSE"),
  getDepartmentPatients
);

// NURSE → Read-only patient medical records
router.get(
  "/patients/:patientId/medical-records",
  authenticate,
  authorizeRoles("NURSE"),
  getDepartmentPatientMedicalRecord
);

// ADMIN → Create Nurse
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  createNurse
);

// ADMIN → Get all Nurses
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getAllNurses
);

// ADMIN → Update Nurse
router.put(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateNurse
);

// ADMIN → Activate / deactivate Nurse
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  updateNurseStatus
);

module.exports = router;
