const mongoose = require("mongoose");

const pharmacyStaffSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    pharmacyStaffId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },

    qualification: {
      type: String,
      trim: true,
      default: "",
    },

    experienceYears: {
      type: Number,
      default: 0,
      min: 0,
    },

    licenseNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "PharmacyStaff",
  pharmacyStaffSchema
);
