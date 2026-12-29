const mongoose = require("mongoose");

const Patient = require("../models/Patient");
const Appointment = require("../models/Appointment");
const Queue = require("../models/Queue");
const Consultation = require("../models/Consultation");
const MedicalRecord = require("../models/MedicalRecord");
const AuditLog = require("../models/AuditLog");

const ACTIVE_APPOINTMENT_STATUSES = [
  "BOOKED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_CONSULTATION",
];

const ACTIVE_QUEUE_STATUSES = [
  "WAITING",
  "CALLED",
  "IN_CONSULTATION",
];

const getNurseDepartmentId = (req) => {
  if (req.user?.role !== "NURSE" || !req.user?.departmentId) {
    return null;
  }

  return req.user.departmentId;
};

const writeMedicalRecordAudit = async (req, patientId) => {
  await AuditLog.create({
    actorId: req.user._id,
    actorName: req.user.name,
    actorEmail: req.user.email,
    actorRole: "NURSE",
    action: "VIEW",
    module: "MEDICAL_RECORDS",
    description: "Nurse viewed a patient's medical records.",
    resourceType: "Patient",
    resourceId: patientId.toString(),
    metadata: {
      departmentId: req.user.departmentId,
    },
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || null,
    status: "SUCCESS",
  });
};

// ============================================================
// NURSE → GET PATIENTS IN ASSIGNED DEPARTMENT
// ============================================================

const getDepartmentPatients = async (req, res, next) => {
  try {
    const departmentId = getNurseDepartmentId(req);

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Nurse department access is unavailable.",
      });
    }

    const [appointmentPatientIds, queuePatientIds] = await Promise.all([
      Appointment.distinct("patientId", {
        departmentId,
        active: true,
        status: { $in: ACTIVE_APPOINTMENT_STATUSES },
      }),

      Queue.distinct("patientId", {
        departmentId,
        status: { $in: ACTIVE_QUEUE_STATUSES },
      }),
    ]);

    const patientIds = [
      ...new Set([
        ...appointmentPatientIds.map(String),
        ...queuePatientIds.map(String),
      ]),
    ];

    if (patientIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        patients: [],
      });
    }

    const patients = await Patient.find({
      _id: { $in: patientIds },
      active: true,
    })
      .select(
        "patientId userId dateOfBirth gender bloodGroup phone allergies"
      )
      .populate({
        path: "userId",
        select: "name email phone active",
      })
      .sort({ createdAt: -1 })
      .lean();

    const visiblePatients = patients
      .filter((patient) => patient.userId?.active)
      .map((patient) => ({
        _id: patient._id,
        patientId: patient.patientId,
        name: patient.userId.name,
        email: patient.userId.email,
        phone: patient.phone || patient.userId.phone || "",
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
      }));

    return res.status(200).json({
      success: true,
      count: visiblePatients.length,
      departmentId,
      patients: visiblePatients,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// NURSE → VIEW DEPARTMENT-ELIGIBLE PATIENT RECORDS
// ============================================================

const getDepartmentPatientMedicalRecord = async (req, res, next) => {
  try {
    const departmentId = getNurseDepartmentId(req);
    const { patientId } = req.params;

    if (!departmentId) {
      return res.status(403).json({
        success: false,
        message: "Nurse department access is unavailable.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient ID.",
      });
    }

    const patient = await Patient.findOne({
      _id: patientId,
      active: true,
    })
      .select(
        "patientId userId dateOfBirth gender bloodGroup phone address allergies chronicConditions currentMedications medicalNotes"
      )
      .populate({
        path: "userId",
        select: "name email phone active",
      })
      .lean();

    if (!patient || !patient.userId?.active) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    // Verify that this patient has an active appointment or queue
    // in the authenticated Nurse's assigned department.
    const [appointment, queue] = await Promise.all([
      Appointment.exists({
        patientId,
        departmentId,
        active: true,
        status: { $in: ACTIVE_APPOINTMENT_STATUSES },
      }),

      Queue.exists({
        patientId,
        departmentId,
        status: { $in: ACTIVE_QUEUE_STATUSES },
      }),
    ]);

    if (!appointment && !queue) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to access this patient outside your assigned department.",
      });
    }

    const [medicalRecord, consultations] = await Promise.all([
      MedicalRecord.findOne({ patientId })
        .select(
          "allergies chronicConditions currentMedications pastMedicalHistory surgicalHistory familyHistory medicalNotes importantInformation createdAt updatedAt"
        )
        .lean(),

      Consultation.find({
        patientId,
        departmentId,
      })
        .select(
          "consultationId doctorId symptoms diagnosis clinicalNotes treatmentPlan vitalSigns followUpRequired followUpDate status startedAt completedAt createdAt"
        )
        .populate({
          path: "doctorId",
          select: "doctorId specialization qualification",
        })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    // Audit the successful access without recording medical details.
    await writeMedicalRecordAudit(req, patient._id);

    return res.status(200).json({
      success: true,
      patient: {
        _id: patient._id,
        patientId: patient.patientId,
        name: patient.userId.name,
        email: patient.userId.email,
        phone: patient.phone || patient.userId.phone || "",
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        address: patient.address,
        allergies: patient.allergies || [],
        chronicConditions: patient.chronicConditions || [],
        currentMedications: patient.currentMedications || [],
        medicalNotes: patient.medicalNotes || "",
      },
      medicalRecord,
      consultations,
      accessScope: "ASSIGNED_DEPARTMENT",
      readOnly: true,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDepartmentPatients,
  getDepartmentPatientMedicalRecord,
};
