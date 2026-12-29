
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    // User who performed the action
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    actorName: {
      type: String,
      required: true,
      trim: true,
    },

    actorEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    actorRole: {
      type: String,
      required: true,
      trim: true,
    },

    // Type of activity
    action: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    // Hospital module where the activity occurred
    module: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    // Record affected by the activity
    resourceType: {
      type: String,
      default: null,
      trim: true,
    },

    resourceId: {
      type: String,
      default: null,
      trim: true,
    },

    // Additional details about the activity
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    // Request information
    ipAddress: {
      type: String,
      default: null,
    },

    userAgent: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: ["SUCCESS", "FAILED"],
      default: "SUCCESS",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Efficient sorting and filtering
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
