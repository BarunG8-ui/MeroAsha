const mongoose = require("mongoose");

const invoiceCounterSchema = new mongoose.Schema(
  {
    counterKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sequence: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "InvoiceCounter",
  invoiceCounterSchema
);
