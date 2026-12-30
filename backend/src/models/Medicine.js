const mongoose = require("mongoose");

const medicineSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    genericName: {
      type: String,
      required: true,
      trim: true,
    },

    brandName: {
      type: String,
      trim: true,
      default: "",
    },

    category: {
      type: String,
      required: true,
      enum: [
        "TABLET",
        "CAPSULE",
        "SYRUP",
        "INJECTION",
        "CREAM",
        "OINTMENT",
        "DROPS",
        "INHALER",
        "OTHER",
      ],
    },

    productCategory: {
      type: String,
      enum: [
        "MEDICINES",
        "OTC_MEDICINES",
        "VITAMINS_SUPPLEMENTS",
        "AYURVEDIC_PRODUCTS",
        "MEDICAL_DEVICES",
        "PERSONAL_CARE_HEALTHCARE",
      ],
      default: "MEDICINES",
      index: true,
    },

    subCategory: {
      type: String,
      trim: true,
      default: "",
    },

    strength: {
      type: String,
      required: true,
      trim: true,
    },

    dosageForm: {
      type: String,
      required: true,
      trim: true,
    },

    manufacturer: {
      type: String,
      trim: true,
      default: "",
    },

    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    hsnCode: {
      type: String,
      trim: true,
      default: "",
    },

    gstRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    taxableAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    cgstAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    sgstAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    igstAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    taxAmount: {
      type: Number,
      min: 0,
      default: 0,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    prescriptionRequired: {
      type: Boolean,
      default: true,
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0,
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

medicineSchema.index({ name: 1 });
medicineSchema.index({ genericName: 1 });
medicineSchema.index({ active: 1 });

module.exports = mongoose.model("Medicine", medicineSchema);
