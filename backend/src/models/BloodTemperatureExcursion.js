const mongoose = require("mongoose");

const bloodTemperatureExcursionSchema = new mongoose.Schema(
  {
    storage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodStorage",
      required: true,
    },

    temperatureLog: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodTemperatureLog",
      required: true,
    },

    observedTemperature: {
      type: Number,
      required: true,
    },

    temperatureUnit: {
      type: String,
      enum: ["CELSIUS", "FAHRENHEIT"],
      required: true,
    },

    excursionType: {
      type: String,
      enum: ["BELOW_LIMIT", "ABOVE_LIMIT"],
      required: true,
    },

    detectedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    status: {
      type: String,
      enum: [
        "OPEN",
        "UNDER_INVESTIGATION",
        "RESOLVED",
      ],
      default: "OPEN",
    },

    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    investigatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    investigationRemarks: {
      type: String,
      trim: true,
      default: "",
    },

    correctiveAction: {
      type: String,
      trim: true,
      default: "",
    },

    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

bloodTemperatureExcursionSchema.index({
  storage: 1,
  status: 1,
  detectedAt: -1,
});

module.exports = mongoose.model(
  "BloodTemperatureExcursion",
  bloodTemperatureExcursionSchema
);