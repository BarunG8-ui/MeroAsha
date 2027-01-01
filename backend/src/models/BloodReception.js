const mongoose = require("mongoose");

const bloodReceptionItemSchema = new mongoose.Schema(
  {
    supplyItemId: {
      type: mongoose.Schema.Types.ObjectId,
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

    unitsDispatched: {
      type: Number,
      required: true,
      min: 0,
    },

    unitsReceived: {
      type: Number,
      required: true,
      min: 0,
    },

    unitsRejected: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: true }
);

const bloodReceptionSchema = new mongoose.Schema(
  {
    receptionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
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

    receivedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [bloodReceptionItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one reception item is required.",
      },
    },

    transportTemperature: {
      type: Number,
      default: null,
    },

    temperatureUnit: {
      type: String,
      enum: ["CELSIUS", "FAHRENHEIT"],
      default: "CELSIUS",
    },

    temperatureCondition: {
      type: String,
      enum: ["ACCEPTABLE", "EXCURSION", "NOT_RECORDED"],
      default: "NOT_RECORDED",
    },

    sealCondition: {
      type: String,
      enum: ["INTACT", "DAMAGED", "NOT_VERIFIED"],
      default: "NOT_VERIFIED",
    },

    documentsVerified: {
      type: Boolean,
      default: false,
    },

    documentReference: {
      type: String,
      trim: true,
      default: "",
    },

    remarks: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: ["QUARANTINED", "UNDER_REVIEW", "ACCEPTED", "REJECTED"],
      default: "QUARANTINED",
      index: true,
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

bloodReceptionSchema.index({ status: 1, receivedAt: -1 });
bloodReceptionSchema.index({ bloodSupply: 1, receivedAt: -1 });

module.exports = mongoose.model("BloodReception", bloodReceptionSchema);