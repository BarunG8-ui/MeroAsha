
const mongoose = require("mongoose");

const bloodUnitSchema = new mongoose.Schema(
  {
    // Unique identifier printed on the blood bag
    unitNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    // Reception and supply traceability
    bloodReception: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodReception",
      required: true,
      index: true,
    },

    bloodSupply: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodSupply",
      required: true,
      index: true,
    },

    externalBloodCentre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExternalBloodCentre",
      required: true,
    },

    bloodGroup: {
      type: String,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
      required: true,
    },

    componentType: {
      type: String,
      enum: [
        "WHOLE_BLOOD",
        "RED_CELLS",
        "PLASMA",
        "PLATELETS",
        "CRYOPRECIPITATE",
      ],
      required: true,
    },

    // Unit quantity
    volume: {
      type: Number,
      min: 0,
      default: null,
    },

    volumeUnit: {
      type: String,
      enum: ["ML"],
      default: "ML",
    },

    // Collection and expiry information supplied by the external centre
    collectionDate: {
      type: Date,
      required: true,
    },

    expiryDate: {
      type: Date,
      required: true,
      index: true,
    },

    // Storage information
    storageLocation: {
      type: String,
      trim: true,
      default: "",
    },

    storage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodStorage",
      default: null,
      index: true,
    },

    storageTemperature: {
      type: Number,
      default: null,
    },

    temperatureUnit: {
      type: String,
      enum: ["CELSIUS", "FAHRENHEIT"],
      default: "CELSIUS",
    },

    // Document and label verification
    labelVerified: {
      type: Boolean,
      default: false,
    },

    sourceDocumentsVerified: {
      type: Boolean,
      default: false,
    },

    screeningReportReference: {
      type: String,
      trim: true,
      default: "",
    },

    bloodUnitRemarks: {
      type: String,
      trim: true,
      default: "",
    },

    // Quarantine and release workflow
    status: {
      type: String,
      enum: [
        "QUARANTINED",
        "UNDER_REVIEW",
        "AVAILABLE",
        "RESERVED",
        "ISSUED",
        "RETURNED",
        "REJECTED",
        "EXPIRED",
        "WASTED",
      ],
      default: "QUARANTINED",
      index: true,
    },

    verificationStatus: {
      type: String,
      enum: [
        "PENDING",
        "VERIFIED",
        "FAILED",
      ],
      default: "PENDING",
      index: true,
    },

    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    verificationRemarks: {
      type: String,
      trim: true,
      default: "",
    },

    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    releasedAt: {
      type: Date,
      default: null,
    },

    releaseRemarks: {
      type: String,
      trim: true,
      default: "",
    },

    // Audit information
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

// Search and operational indexes
bloodUnitSchema.index({ bloodGroup: 1, componentType: 1, status: 1 });

bloodUnitSchema.index({ expiryDate: 1, status: 1 });

bloodUnitSchema.index({ bloodReception: 1, status: 1 });

bloodUnitSchema.index({ bloodSupply: 1, createdAt: -1 });

module.exports = mongoose.model("BloodUnit", bloodUnitSchema);
