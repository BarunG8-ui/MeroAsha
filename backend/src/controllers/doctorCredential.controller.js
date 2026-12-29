const mongoose = require("mongoose");

const Doctor = require("../models/Doctor");
const DoctorCredential = require("../models/DoctorCredential");
const AuditLog = require("../models/AuditLog");

const {
  uploadCredentialDocument,
  openCredentialDocument,
  deleteCredentialDocument,
} = require("../services/gridfs.service");

const getFileType = (buffer) => {
  if (
    buffer.length >= 5 &&
    buffer.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    return "application/pdf";
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return "image/png";
  }

  return null;
};

const sanitizeFilename = (name) => {
  const basename = String(name || "document")
    .split(/[\\/]/)
    .pop();

  return basename
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120) || "document";
};

const submitDoctorCredential = async (req, res, next) => {
  const uploadedFileIds = [];
  let credential = null;

  try {
    if (req.user?.role !== "DOCTOR" || !req.user?.doctorId) {
      return res.status(403).json({
        success: false,
        message: "An active doctor profile is required.",
      });
    }

    const {
      registrationNumber,
      issuingAuthority,
      qualification,
      specialty,
      registrationExpiryDate,
    } = req.body;

    if (
      typeof registrationNumber !== "string" ||
      !registrationNumber.trim() ||
      typeof issuingAuthority !== "string" ||
      !issuingAuthority.trim() ||
      typeof qualification !== "string" ||
      !qualification.trim() ||
      typeof specialty !== "string" ||
      !specialty.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Registration number, issuing authority, qualification and specialty are required.",
      });
    }

    const values = [
      registrationNumber,
      issuingAuthority,
      qualification,
      specialty,
    ];

    if (values.some((value) => value.trim().length > 150)) {
      return res.status(400).json({
        success: false,
        message: "Credential fields must not exceed 150 characters.",
      });
    }

    if (
      registrationExpiryDate !== undefined &&
      registrationExpiryDate !== ""
    ) {
      const expiry = new Date(registrationExpiryDate);

      if (Number.isNaN(expiry.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid registration expiry date.",
        });
      }
    }

    if (
      !Array.isArray(req.files) ||
      req.files.length < 1 ||
      req.files.length > 3
    ) {
      return res.status(400).json({
        success: false,
        message: "Upload between 1 and 3 supporting documents.",
      });
    }

    const doctor = await Doctor.findOne({
      _id: req.user.doctorId,
      userId: req.user._id,
      active: true,
    });

    if (!doctor) {
      return res.status(403).json({
        success: false,
        message: "Active doctor profile not found.",
      });
    }

    // Validate every file before uploading any file.
    const validatedFiles = [];

    for (const file of req.files) {
      const detectedType = getFileType(file.buffer);

      if (!detectedType) {
        return res.status(400).json({
          success: false,
          message:
            "A document has an unsupported or invalid file signature. Only valid PDF, JPEG and PNG files are accepted.",
        });
      }

      validatedFiles.push({
        buffer: file.buffer,
        contentType: detectedType,
        originalName: sanitizeFilename(file.originalname),
      });
    }

    const documents = [];

    for (const file of validatedFiles) {
      const uploaded = await uploadCredentialDocument({
        buffer: file.buffer,
        originalName: file.originalName,
        contentType: file.contentType,
        uploadedBy: req.user._id,
        doctorId: doctor._id,
      });

      uploadedFileIds.push(uploaded.fileId);

      documents.push({
        fileId: uploaded.fileId,
        originalName: file.originalName,
        contentType: file.contentType,
        uploadedAt: new Date(),
      });
    }

    credential = await DoctorCredential.create({
      doctorId: doctor._id,
      registrationNumber: registrationNumber.trim(),
      issuingAuthority: issuingAuthority.trim(),
      qualification: qualification.trim(),
      specialty: specialty.trim(),
      registrationExpiryDate:
        registrationExpiryDate
          ? new Date(registrationExpiryDate)
          : null,
      documents,
      status: "PENDING_VERIFICATION",
      submittedAt: new Date(),
    });

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "SUBMIT",
      module: "DOCTOR_CREDENTIALS",
      description: "Doctor submitted professional credentials for verification.",
      resourceType: "DoctorCredential",
      resourceId: credential._id.toString(),
      metadata: {
        doctorId: doctor._id.toString(),
        documentCount: documents.length,
        status: credential.status,
      },
      ipAddress: req.ip,
      userAgent: req.get("user-agent") || null,
      status: "SUCCESS",
    });

    return res.status(201).json({
      success: true,
      message: "Credentials submitted for administrator verification.",
      credential: {
        id: credential._id,
        registrationNumber: credential.registrationNumber,
        issuingAuthority: credential.issuingAuthority,
        qualification: credential.qualification,
        specialty: credential.specialty,
        status: credential.status,
        submittedAt: credential.submittedAt,
        documents: credential.documents.map((document) => ({
          id: document._id,
          originalName: document.originalName,
          contentType: document.contentType,
        })),
      },
    });
  } catch (error) {
    // Remove the database record first, so no record references
    // GridFS files that have already been deleted.
    let cleanupSafe = true;

    if (credential?._id) {
      try {
        await DoctorCredential.deleteOne({ _id: credential._id });
      } catch (cleanupError) {
        cleanupSafe = false;
        console.error(
          "Credential record cleanup failed:",
          cleanupError.message
        );
      }
    }

    if (cleanupSafe) {
      await Promise.all(
        uploadedFileIds.map(async (fileId) => {
          try {
            await deleteCredentialDocument(fileId);
          } catch (cleanupError) {
            console.error(
              "Credential document cleanup failed:",
              cleanupError.message
            );
          }
        })
      );
    }

    next(error);
  }
};


// Doctor: view only their own credential submissions.
const getMyDoctorCredentials = async (req, res, next) => {
  try {
    if (req.user?.role !== "DOCTOR" || !req.user?.doctorId) {
      return res.status(403).json({
        success: false,
        message: "An active doctor profile is required.",
      });
    }

    const credentials = await DoctorCredential.find({
      doctorId: req.user.doctorId,
    })
      .select("-documents.fileId")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: credentials.length,
      credentials,
    });
  } catch (error) {
    next(error);
  }
};

// Admin: view credential submissions awaiting review.
const getPendingDoctorCredentials = async (req, res, next) => {
  try {
    const credentials = await DoctorCredential.find({
      status: { $in: ["PENDING_VERIFICATION", "UNDER_REVIEW"] },
    })
      .select("-documents.fileId")
      .populate({
        path: "doctorId",
        select: "doctorId departmentId specialization qualification userId",
        populate: {
          path: "userId",
          select: "name email",
        },
      })
      .sort({ submittedAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: credentials.length,
      credentials,
    });
  } catch (error) {
    next(error);
  }
};


// Admin: verify or reject a submitted professional credential.
const reviewDoctorCredential = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { decision, reviewReason, verificationReference } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid credential ID.",
      });
    }

    if (!["VERIFIED", "REJECTED"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Decision must be VERIFIED or REJECTED.",
      });
    }

    if (
      typeof reviewReason !== "string" ||
      !reviewReason.trim() ||
      reviewReason.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "A review reason is required and must not exceed 1000 characters.",
      });
    }

    if (
      verificationReference !== undefined &&
      (typeof verificationReference !== "string" ||
        verificationReference.trim().length > 150)
    ) {
      return res.status(400).json({
        success: false,
        message: "Verification reference must be a string of at most 150 characters.",
      });
    }

    const existing = await DoctorCredential.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Credential submission not found.",
      });
    }

    if (
      !["PENDING_VERIFICATION", "UNDER_REVIEW"].includes(existing.status)
    ) {
      return res.status(409).json({
        success: false,
        message: "This credential has already been reviewed or is not reviewable.",
      });
    }

    if (
      decision === "VERIFIED" &&
      existing.registrationExpiryDate &&
      existing.registrationExpiryDate.getTime() < Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: "Expired professional registration cannot be verified.",
      });
    }

    const reviewedAt = new Date();

    // Conditional update prevents two administrators from reviewing
    // the same pending submission at the same time.
    const updated = await DoctorCredential.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ["PENDING_VERIFICATION", "UNDER_REVIEW"] },
      },
      {
        $set: {
          status: decision,
          reviewedBy: req.user._id,
          reviewedAt,
          reviewReason: reviewReason.trim(),
          verificationReference:
            verificationReference?.trim() || "",
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Credential was changed by another reviewer. Refresh and try again.",
      });
    }

    try {
      await AuditLog.create({
        actorId: req.user._id,
        actorName: req.user.name,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: decision === "VERIFIED" ? "APPROVE" : "REJECT",
        module: "DOCTOR_CREDENTIALS",
        description:
          decision === "VERIFIED"
            ? "Administrator verified a doctor's professional credential."
            : "Administrator rejected a doctor's professional credential.",
        resourceType: "DoctorCredential",
        resourceId: updated._id.toString(),
        metadata: {
          doctorId: updated.doctorId.toString(),
          decision,
          reviewReason: reviewReason.trim(),
          verificationReference:
            verificationReference?.trim() || "",
        },
        ipAddress: req.ip,
        userAgent: req.get("user-agent") || null,
        status: "SUCCESS",
      });
    } catch (auditError) {
      // Roll back only if this exact review is still the latest update.
      await DoctorCredential.updateOne(
        {
          _id: updated._id,
          status: decision,
          reviewedBy: req.user._id,
          reviewedAt,
        },
        {
          $set: {
            status: existing.status,
            reviewedBy: existing.reviewedBy,
            reviewedAt: existing.reviewedAt,
            reviewReason: existing.reviewReason,
            verificationReference: existing.verificationReference,
          },
        }
      );

      throw auditError;
    }

    return res.status(200).json({
      success: true,
      message:
        decision === "VERIFIED"
          ? "Professional credential verified. Clinical privileges remain separately controlled."
          : "Professional credential rejected.",
      credential: updated,
    });
  } catch (error) {
    next(error);
  }
};


// Doctor owner or administrator: retrieve a protected credential document.
const getCredentialDocument = async (req, res, next) => {
  try {
    const { id, documentId } = req.params;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(documentId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid credential or document ID.",
      });
    }

    const credential = await DoctorCredential.findById(id);

    if (!credential) {
      return res.status(404).json({
        success: false,
        message: "Credential submission not found.",
      });
    }

    const isAdmin = req.user?.role === "ADMIN";
    const isOwner =
      req.user?.role === "DOCTOR" &&
      req.user?.doctorId &&
      credential.doctorId.toString() === req.user.doctorId.toString();

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this document.",
      });
    }

    const document = credential.documents.id(documentId);

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Credential document not found.",
      });
    }

    await AuditLog.create({
      actorId: req.user._id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      actorRole: req.user.role,
      action: "VIEW_DOCUMENT",
      module: "DOCTOR_CREDENTIALS",
      description: "User accessed a protected doctor credential document.",
      resourceType: "DoctorCredential",
      resourceId: credential._id.toString(),
      metadata: {
        documentId: document._id.toString(),
        doctorId: credential.doctorId.toString(),
      },
      ipAddress: req.ip,
      userAgent: req.get("user-agent") || null,
      status: "SUCCESS",
    });

    const stream = openCredentialDocument(document.fileId);

    stream.once("error", (error) => {
      console.error("Credential document retrieval failed:", error.message);

      if (!res.headersSent) {
        return res.status(404).json({
          success: false,
          message: "Stored credential document could not be found.",
        });
      }

      res.destroy(error);
    });

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(document.originalName)}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Security-Policy", "sandbox");

    stream.pipe(res);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  submitDoctorCredential,
  getMyDoctorCredentials,
  getPendingDoctorCredentials,
  reviewDoctorCredential,
  getCredentialDocument,
};
