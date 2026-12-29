
const express = require("express");
const router = express.Router();

const {
  getPublicBloodAvailability,
} = require("../controllers/bloodPublic.controller");

router.get("/availability", getPublicBloodAvailability);

module.exports = router;
