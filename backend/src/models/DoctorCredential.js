const mongoose = require("mongoose");

const credentialDocumentSchema = new mongoose.Schema(
  {
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    contentType: {
      type: String,
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const doctorCredentialSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },

    registrationNumber: {
      type: String,
      required: true,
      trim: true,
    },

    issuingAuthority: {
      type: String,
      required: true,
      trim: true,
    },

    qualification: {
      type: String,
      required: true,
      trim: true,
    },

    specialty: {
      type: String,
      required: true,
      trim: true,
    },

    registrationExpiryDate: {
      type: Date,
      default: null,
    },

    documents: {
      type: [credentialDocumentSchema],
      validate: {
        validator: (documents) =>
          Array.isArray(documents) && documents.length > 0,
        message: "At least one supporting document is required.",
      },
    },

    status: {
      type: String,
      enum: [
        "PENDING_VERIFICATION",
        "UNDER_REVIEW",
        "VERIFIED",
        "REJECTED",
        "SUSPENDED",
        "EXPIRED",
      ],
      default: "PENDING_VERIFICATION",
      index: true,
    },

    submittedAt: {
      type: Date,
      default: Date.now,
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

    reviewReason: {
      type: String,
      trim: true,
      default: "",
    },

    verificationReference: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

doctorCredentialSchema.index({
  doctorId: 1,
  createdAt: -1,
});

doctorCredentialSchema.index({
  registrationNumber: 1,
  issuingAuthority: 1,
});

module.exports = mongoose.model(
  "DoctorCredential",
  doctorCredentialSchema
);
