
const mongoose = require("mongoose");

const MedicalRecord = require("../models/MedicalRecord");
const Patient = require("../models/Patient");

// ============================================================
// HELPERS
// ============================================================

const getUserId = (req) => req.user?._id || req.user?.userId;

const getRole = (req) =>
  String(req.user?.role || "").toUpperCase();

const isAdminOrDoctor = (req) =>
  ["ADMIN", "DOCTOR"].includes(getRole(req));

const populateMedicalRecord = (recordId) =>
  MedicalRecord.findById(recordId)
    .populate({
      path: "patientId",
      populate: {
        path: "userId",
        select: "name email phone",
      },
    })
    .populate({
      path: "lastUpdatedBy",
      select: "name email role",
    });

/**
 * Finds an existing medical record or creates one.
 * Does not overwrite an existing patient's medical history.
 */
const ensureMedicalRecord = async (patient, userId) => {
  let record = await MedicalRecord.findOne({
    patientId: patient._id,
  });

  if (record) {
    return record;
  }

  try {
    record = await MedicalRecord.create({
      patientId: patient._id,
      allergies: [],
      chronicConditions: [],
      currentMedications: [],
      pastMedicalHistory: "",
      surgicalHistory: "",
      familyHistory: "",
      medicalNotes: "",
      importantInformation: "",
      lastUpdatedBy: userId,
    });

    return record;
  } catch (error) {
    // Handle a concurrent request if the schema has a unique
    // patientId index and another request created the record first.
    if (error.code === 11000) {
      const existingRecord = await MedicalRecord.findOne({
        patientId: patient._id,
      });

      if (existingRecord) {
        return existingRecord;
      }
    }

    throw error;
  }
};

const validObjectId = (id) =>
  typeof id === "string" && mongoose.isValidObjectId(id);

const findActivePatientByUser = async (userId) =>
  Patient.findOne({
    userId,
    active: true,
  });

// ============================================================
// GET MY MEDICAL RECORD
// GET /api/medical-records/me
// PATIENT: own record only
// ============================================================

const getMyMedicalRecord = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required.",
      });
    }

    const patient = await findActivePatientByUser(userId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const record = await ensureMedicalRecord(patient, userId);

    const medicalRecord = await populateMedicalRecord(record._id);

    return res.status(200).json({
      success: true,
      message: "Medical record retrieved successfully.",
      medicalRecord,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// GET MEDICAL RECORD BY RECORD ID
// GET /api/medical-records/:id
// ADMIN / DOCTOR / PATIENT
// PATIENT: own record only
// ============================================================

const getMedicalRecordById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medical record ID.",
      });
    }

    const medicalRecord = await populateMedicalRecord(id);

    if (!medicalRecord) {
      return res.status(404).json({
        success: false,
        message: "Medical record not found.",
      });
    }

    if (getRole(req) === "PATIENT") {
      const recordPatient = medicalRecord.patientId;
      const recordOwnerId =
        recordPatient?.userId?._id || recordPatient?.userId;

      if (
        !recordOwnerId ||
        String(recordOwnerId) !== String(getUserId(req))
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to access this medical record.",
        });
      }
    }

    return res.status(200).json({
      success: true,
      medicalRecord,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// GET MEDICAL RECORD BY PATIENT ID
// GET /api/medical-records/patient/:patientId
// ============================================================

const getPatientMedicalRecord = async (req, res, next) => {
  try {
    const { patientId } = req.params;

    if (!validObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    const patient = await Patient.findById(patientId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    if (
      getRole(req) === "PATIENT" &&
      String(patient.userId) !== String(getUserId(req))
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to access this medical record.",
      });
    }

    let record = await MedicalRecord.findOne({
      patientId: patient._id,
    });

    // Only the patient's own request creates a missing record.
    if (
      !record &&
      getRole(req) === "PATIENT" &&
      String(patient.userId) === String(getUserId(req))
    ) {
      record = await ensureMedicalRecord(patient, getUserId(req));
    }

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Medical record not found.",
      });
    }

    const medicalRecord = await populateMedicalRecord(record._id);

    return res.status(200).json({
      success: true,
      medicalRecord,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// GET ALL MEDICAL RECORDS
// GET /api/medical-records
// ADMIN / DOCTOR
// ============================================================

const getMedicalRecords = async (req, res, next) => {
  try {
    if (!isAdminOrDoctor(req)) {
      return res.status(403).json({
        success: false,
        message:
          "Only doctors and administrators can view all medical records.",
      });
    }

    const records = await MedicalRecord.find()
      .populate({
        path: "patientId",
        populate: {
          path: "userId",
          select: "name email phone",
        },
      })
      .populate({
        path: "lastUpdatedBy",
        select: "name email role",
      })
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      success: true,
      count: records.length,
      medicalRecords: records,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// CREATE MEDICAL RECORD
// POST /api/medical-records
// ADMIN / DOCTOR
// ============================================================

const createMedicalRecord = async (req, res, next) => {
  try {
    if (!isAdminOrDoctor(req)) {
      return res.status(403).json({
        success: false,
        message:
          "Only doctors and administrators can create medical records.",
      });
    }

    const {
      patientId,
      allergies,
      chronicConditions,
      currentMedications,
      pastMedicalHistory,
      surgicalHistory,
      familyHistory,
      medicalNotes,
      importantInformation,
    } = req.body;

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: "Patient ID is required.",
      });
    }

    if (!validObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    const patient = await Patient.findById(patientId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const existingRecord = await MedicalRecord.findOne({
      patientId: patient._id,
    });

    if (existingRecord) {
      return res.status(409).json({
        success: false,
        message: "Medical record already exists for this patient.",
        medicalRecord: await populateMedicalRecord(
          existingRecord._id
        ),
      });
    }

    const record = await MedicalRecord.create({
      patientId: patient._id,
      allergies: Array.isArray(allergies) ? allergies : [],
      chronicConditions: Array.isArray(chronicConditions)
        ? chronicConditions
        : [],
      currentMedications: Array.isArray(currentMedications)
        ? currentMedications
        : [],
      pastMedicalHistory: pastMedicalHistory || "",
      surgicalHistory: surgicalHistory || "",
      familyHistory: familyHistory || "",
      medicalNotes: medicalNotes || "",
      importantInformation: importantInformation || "",
      lastUpdatedBy: getUserId(req),
    });

    return res.status(201).json({
      success: true,
      message: "Medical record created successfully.",
      medicalRecord: await populateMedicalRecord(record._id),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A medical record already exists for this patient.",
      });
    }

    return next(error);
  }
};

// ============================================================
// UPDATE PATIENT MEDICAL RECORD
// PATCH /api/medical-records/patient/:patientId
// ADMIN / DOCTOR
// ============================================================

const updateMedicalRecord = async (req, res, next) => {
  try {
    if (!isAdminOrDoctor(req)) {
      return res.status(403).json({
        success: false,
        message:
          "Only doctors and administrators can edit medical records.",
      });
    }

    const { patientId } = req.params;

    if (!validObjectId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    const patient = await Patient.findById(patientId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const record = await ensureMedicalRecord(
      patient,
      getUserId(req)
    );

    const arrayFields = [
      "allergies",
      "chronicConditions",
      "currentMedications",
    ];

    const textFields = [
      "pastMedicalHistory",
      "surgicalHistory",
      "familyHistory",
      "medicalNotes",
      "importantInformation",
    ];

    for (const field of arrayFields) {
      if (req.body[field] !== undefined) {
        if (!Array.isArray(req.body[field])) {
          return res.status(400).json({
            success: false,
            message: `${field} must be an array.`,
          });
        }

        record[field] = req.body[field];
      }
    }

    for (const field of textFields) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== "string") {
          return res.status(400).json({
            success: false,
            message: `${field} must be text.`,
          });
        }

        record[field] = req.body[field].trim();
      }
    }

    record.lastUpdatedBy = getUserId(req);

    await record.save();

    return res.status(200).json({
      success: true,
      message: "Medical record updated successfully.",
      medicalRecord: await populateMedicalRecord(record._id),
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  getMyMedicalRecord,
  getMedicalRecordById,
  getPatientMedicalRecord,
  getMedicalRecords,
  createMedicalRecord,
  updateMedicalRecord,
};
