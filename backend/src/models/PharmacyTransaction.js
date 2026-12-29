const mongoose = require("mongoose");

const pharmacyItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
    },

    stockId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MedicineStock",
      required: true,
    },

    medicineName: {
      type: String,
      required: true,
      trim: true,
    },

    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    _id: true,
  }
);

const pharmacyTransactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    saleType: {
      type: String,
      enum: ["PRESCRIPTION", "OTC"],
      default: "PRESCRIPTION",
      required: true,
    },

    prescriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prescription",
      required: function () {
        return this.saleType === "PRESCRIPTION";
      },
    },

    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: false,
      default: null,
    },

    dispensedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    items: {
      type: [pharmacyItemSchema],
      required: true,
      validate: {
        validator: (value) => value.length > 0,
        message: "At least one pharmacy item is required",
      },
    },

    subtotal: {
      type: Number,
      min: 0,
      default: 0,
    },

    discountPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    discountAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: ["CASH", "UPI", "CARD"],
      default: "CASH",
    },

    amountPaid: {
      type: Number,
      min: 0,
      default: 0,
    },

    changeDue: {
      type: Number,
      min: 0,
      default: 0,
    },

    paymentStatus: {
      type: String,
      enum: [
        "PENDING",
        "PAID",
        "PARTIALLY_PAID",
        "CANCELLED",
      ],
      default: "PENDING",
    },

    dispensingStatus: {
      type: String,
      enum: [
        "DISPENSED",
        "PARTIALLY_DISPENSED",
        "CANCELLED",
      ],
      default: "DISPENSED",
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    dispensedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

pharmacyTransactionSchema.index({
  prescriptionId: 1,
});

pharmacyTransactionSchema.index({
  patientId: 1,
});

pharmacyTransactionSchema.index({
  dispensedAt: -1,
});

module.exports = mongoose.model(
  "PharmacyTransaction",
  pharmacyTransactionSchema
);