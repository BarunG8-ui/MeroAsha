
const mongoose = require("mongoose");

const bloodSupplyItemSchema = new mongoose.Schema(
  {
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

    unitsOrdered: {
      type: Number,
      required: true,
      min: 1,
    },

    unitsDispatched: {
      type: Number,
      default: 0,
      min: 0,
    },

    unitsReceived: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: true }
);

const bloodSupplySchema = new mongoose.Schema(
  {
    supplyId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    externalBloodCentre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExternalBloodCentre",
      required: true,
      index: true,
    },

    supplierReference: {
      type: String,
      trim: true,
      default: "",
    },

    items: {
      type: [bloodSupplyItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "At least one blood supply item is required.",
      },
    },

    orderDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    expectedDeliveryDate: {
      type: Date,
      required: true,
    },

    dispatchedAt: {
      type: Date,
      default: null,
    },

    deliveredAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: [
        "DRAFT",
        "ORDERED",
        "DISPATCHED",
        "PARTIALLY_RECEIVED",
        "RECEIVED",
        "CANCELLED",
      ],
      default: "DRAFT",
      index: true,
    },

    transportReference: {
      type: String,
      trim: true,
      default: "",
    },

    deliveryRemarks: {
      type: String,
      trim: true,
      default: "",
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

bloodSupplySchema.index({ status: 1, orderDate: -1 });
bloodSupplySchema.index({ externalBloodCentre: 1, createdAt: -1 });

module.exports = mongoose.model("BloodSupply", bloodSupplySchema);
