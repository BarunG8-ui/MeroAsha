const mongoose = require("mongoose");

const bloodStorageSchema = new mongoose.Schema(
  {
    storageCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    storageName: {
      type: String,
      required: true,
      trim: true,
    },

    storageType: {
      type: String,
      required: true,
      enum: [
        "BLOOD_BANK_REFRIGERATOR",
        "PLASMA_FREEZER",
        "PLATELET_INCUBATOR",
        "OTHER",
      ],
    },

    supportedComponents: {
      type: [
        {
          type: String,
          enum: [
            "WHOLE_BLOOD",
            "RED_CELLS",
            "PLASMA",
            "PLATELETS",
            "CRYOPRECIPITATE",
          ],
        },
      ],
      required: true,
      validate: {
        validator: (components) =>
          Array.isArray(components) &&
          components.length > 0 &&
          new Set(components).size === components.length,
        message:
          "Select at least one supported component without duplicates.",
      },
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    minimumTemperature: {
      type: Number,
      required: true,
    },

    maximumTemperature: {
      type: Number,
      required: true,
    },

    temperatureUnit: {
      type: String,
      enum: ["CELSIUS", "FAHRENHEIT"],
      default: "CELSIUS",
    },

    currentTemperature: {
      type: Number,
      default: null,
    },

    lastTemperatureCheck: {
      type: Date,
      default: null,
    },

    temperatureMonitoringIntervalMinutes: {
      type: Number,
      required: true,
      min: 1,
      default: 15,
    },

    equipmentStatus: {
      type: String,
      enum: [
        "OPERATIONAL",
        "WARNING",
        "OUT_OF_SERVICE",
        "MAINTENANCE",
      ],
      default: "OPERATIONAL",
    },

    active: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

bloodStorageSchema.index({
  equipmentStatus: 1,
  active: 1,
});

bloodStorageSchema.index({
  storageType: 1,
  active: 1,
});

module.exports = mongoose.model(
  "BloodStorage",
  bloodStorageSchema
);