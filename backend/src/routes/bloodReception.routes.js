const express = require("express");

const {
  receiveBloodSupply,
} = require("../controllers/bloodReception.controller");

const { authenticate } = require("../middleware/auth.middleware");
const { authorizeRoles } = require("../middleware/role.middleware");

const router = express.Router();

router.use(authenticate);
router.use(authorizeRoles("ADMIN", "BLOOD_BANK_STAFF"));

// Receive a dispatched blood supply.
router.post("/:id/receive", receiveBloodSupply);

module.exports = router;