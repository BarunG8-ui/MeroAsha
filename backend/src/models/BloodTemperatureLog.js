const mongoose = require("mongoose");

const bloodTemperatureLogSchema = new mongoose.Schema(
  {
    storage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodStorage",
      required: true,
      index: true,
    },

    recordedTemperature: {
      type: Number,
      required: true,
    },

    temperatureUnit: {
      type: String,
      enum: ["CELSIUS", "FAHRENHEIT"],
      required: true,
    },

    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    condition: {
      type: String,
      enum: [
        "NORMAL",
        "EXCURSION",
      ],
      required: true,
    },

    remarks: {
      type: String,
      trim: true,
      default: "",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    reviewRemarks: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

bloodTemperatureLogSchema.index({
  storage: 1,
  recordedAt: -1,
});

bloodTemperatureLogSchema.index({
  condition: 1,
  recordedAt: -1,
});

module.exports = mongoose.model(
  "BloodTemperatureLog",
  bloodTemperatureLogSchema
);