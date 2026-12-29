const express = require("express");

const {
  submitDoctorCredential,
  getMyDoctorCredentials,
  getPendingDoctorCredentials,
  reviewDoctorCredential,
  getCredentialDocument,
} = require("../controllers/doctorCredential.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const uploadCredentialDocuments = require(
  "../middleware/credentialUpload.middleware"
);

const router = express.Router();

router.post(
  "/submit",
  authenticate,
  authorizeRoles("DOCTOR"),
  uploadCredentialDocuments.array("documents", 3),
  submitDoctorCredential
);

router.get(
  "/my",
  authenticate,
  authorizeRoles("DOCTOR"),
  getMyDoctorCredentials
);

router.get(
  "/pending",
  authenticate,
  authorizeRoles("ADMIN"),
  getPendingDoctorCredentials
);


router.get(
  "/:id/documents/:documentId",
  authenticate,
  authorizeRoles("DOCTOR", "ADMIN"),
  getCredentialDocument
);

router.patch(
  "/:id/review",
  authenticate,
  authorizeRoles("ADMIN"),
  reviewDoctorCredential
);

module.exports = router;
