const mongoose = require("mongoose");

const bloodStorageMovementSchema = new mongoose.Schema(
  {
    bloodUnit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodUnit",
      required: true,
      index: true,
    },

    fromStorage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodStorage",
      default: null,
    },

    toStorage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BloodStorage",
      required: true,
    },

    movementType: {
      type: String,
      enum: ["ASSIGNMENT", "TRANSFER"],
      required: true,
    },

    movedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    movementRemarks: {
      type: String,
      trim: true,
      required: true,
    },

    movedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

bloodStorageMovementSchema.index({
  bloodUnit: 1,
  movedAt: -1,
});

module.exports = mongoose.model(
  "BloodStorageMovement",
  bloodStorageMovementSchema
);