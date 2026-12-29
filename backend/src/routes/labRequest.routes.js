const express = require("express");
const router = express.Router();

const controller = require("../controllers/labRequest.controller");
const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const LAB_VIEW_ROLES = [
  "ADMIN",
  "LAB_STAFF",
  "LAB_ASSISTANT",
  "LAB_TECHNICIAN",
  "PATHOLOGIST",
  "DOCTOR"
];

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  controller.getMyLabRequests
);

router.get(
  "/",
  authenticate,
  authorizeRoles(...LAB_VIEW_ROLES),
  controller.getLabRequests
);

router.post(
  "/",
  authenticate,
  authorizeRoles("DOCTOR"),
  controller.createLabRequest
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles(...LAB_VIEW_ROLES),
  controller.getLabRequestById
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles(
    "ADMIN",
    "LAB_STAFF",
    "LAB_ASSISTANT",
    "LAB_TECHNICIAN"
  ),
  controller.updateLabRequestStatus
);

module.exports = router;
