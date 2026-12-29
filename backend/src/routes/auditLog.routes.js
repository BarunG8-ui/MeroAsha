
const express = require("express");

const {
  getAuditLogs,
} = require("../controllers/auditLog.controller");

const authenticate = require("../middleware/auth.middleware");

const {
  authorizeRoles,
} = require("../middleware/role.middleware");

const router = express.Router();

// GET /api/admin/audit-logs
// Only ADMIN can access audit logs
router.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getAuditLogs
);

module.exports = router;
