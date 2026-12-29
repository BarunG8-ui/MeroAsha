
const mongoose = require("mongoose");

const Prescription = require("../models/Prescription");
const Medicine = require("../models/Medicine");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const emitReportsUpdated = require("../utils/reportEvents");

const generatePrescriptionId = () => {
  return `PRE-${Math.floor(100000 + Math.random() * 900000)}`;
};

// ============================================================
// HELPER: RESOLVE AUTHENTICATED DOCTOR
// ============================================================

const getAuthenticatedDoctorId = (req) => {
  if (req.user?.role !== "DOCTOR") {
    return null;
  }

  return req.user.doctorId || null;
};

// ============================================================
// CREATE PRESCRIPTION
// POST /api/prescriptions
// ============================================================

const createPrescription = async (req, res, next) => {
  try {
    const {
      patientId,
      consultationId,
      medicines,
      notes,
    } = req.body;

    let doctorId = req.body.doctorId;

    if (
      !patientId ||
      !Array.isArray(medicines) ||
      medicines.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Patient and at least one medicine are required.",
      });
    }

    // Doctors must use their own authenticated profile.
    if (req.user?.role === "DOCTOR") {
      doctorId = getAuthenticatedDoctorId(req);

      if (!doctorId) {
        return res.status(404).json({
          success: false,
          message: "Doctor profile not found for this account.",
        });
      }
    }

    if (
      !mongoose.isValidObjectId(patientId) ||
      !mongoose.isValidObjectId(doctorId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid patient or doctor ID.",
      });
    }

    const patient = await Patient.findById(patientId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const doctor = await Doctor.findById(doctorId);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found.",
      });
    }

    const processedMedicines = [];

    for (const item of medicines) {
      if (
        !item.medicineId ||
        !item.dosage ||
        !item.frequency ||
        !item.duration ||
        item.quantity === undefined ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Each medicine requires a valid medicineId, dosage, frequency, duration, and positive integer quantity.",
        });
      }

      if (!mongoose.isValidObjectId(item.medicineId)) {
        return res.status(400).json({
          success: false,
          message: `Invalid medicine ID: ${item.medicineId}`,
        });
      }

      const medicine = await Medicine.findById(item.medicineId);

      if (!medicine || !medicine.active) {
        return res.status(404).json({
          success: false,
          message: `Medicine not found or inactive: ${item.medicineId}`,
        });
      }

      processedMedicines.push({
        medicineId: medicine._id,
        medicineName: `${medicine.name} ${medicine.strength || ""}`.trim(),
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        quantity: Number(item.quantity),
        instructions: item.instructions || "",
      });
    }

    // Generate an ID that does not already exist.
    let prescriptionId;
    let exists = true;

    while (exists) {
      prescriptionId = generatePrescriptionId();
      exists = await Prescription.exists({ prescriptionId });
    }

    const prescription = await Prescription.create({
      prescriptionId,
      patientId: patient._id,
      doctorId: doctor._id,
      consultationId: consultationId || null,
      medicines: processedMedicines,
      notes: notes || "",
      status: "ACTIVE",
    });

    // Notify administrators about the new prescription.
    emitReportsUpdated(req, "Prescription", "created");

    const populatedPrescription = await Prescription.findById(
      prescription._id
    )
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate(
        "doctorId",
        "doctorId specialization qualification"
      )
      .populate(
        "consultationId",
        "consultationId status"
      );

    return res.status(201).json({
      success: true,
      message: "Prescription created successfully.",
      prescription: populatedPrescription,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// PATIENT PRESCRIPTION HISTORY
// GET /api/prescriptions/my
// ============================================================

const getMyPrescriptions = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?._id;

    const patient = await Patient.findOne({ userId });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const prescriptions = await Prescription.find({
      patientId: patient._id,
    })
      .populate(
        "doctorId",
        "doctorId specialization qualification"
      )
      .populate(
        "consultationId",
        "consultationId status"
      )
      .sort({ prescribedAt: -1 });

    return res.status(200).json({
      success: true,
      count: prescriptions.length,
      prescriptions,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// DOCTOR PRESCRIPTION LIST
// GET /api/prescriptions/doctor/my
// ============================================================

const getDoctorPrescriptions = async (req, res, next) => {
  try {
    const doctorId = getAuthenticatedDoctorId(req);

    if (!doctorId) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found for this account.",
      });
    }

    const prescriptions = await Prescription.find({
      doctorId,
    })
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate(
        "consultationId",
        "consultationId status"
      )
      .sort({ prescribedAt: -1 });

    return res.status(200).json({
      success: true,
      count: prescriptions.length,
      prescriptions,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET PRESCRIPTION BY ID
// GET /api/prescriptions/:id
// ============================================================

const getPrescriptionById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid prescription ID.",
      });
    }

    const prescription = await Prescription.findById(id)
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate(
        "doctorId",
        "doctorId specialization qualification"
      )
      .populate(
        "consultationId",
        "consultationId status"
      );

    if (!prescription) {
      return res.status(404).json({
        success: false,
        message: "Prescription not found.",
      });
    }

    // Patients can only access their own prescriptions.
    if (req.user?.role === "PATIENT") {
      const userId = req.user?.userId || req.user?._id;

      const patient = await Patient.findOne({ userId });

      if (
        !patient ||
        prescription.patientId._id.toString() !==
          patient._id.toString()
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot access this prescription.",
        });
      }
    }

    // Doctors can only access prescriptions they created.
    if (req.user?.role === "DOCTOR") {
      const doctorId = getAuthenticatedDoctorId(req);

      if (
        !doctorId ||
        prescription.doctorId._id.toString() !==
          doctorId.toString()
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot access this prescription.",
        });
      }
    }

    return res.status(200).json({
      success: true,
      prescription,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// CANCEL PRESCRIPTION
// PATCH /api/prescriptions/:id/cancel
// ============================================================

const cancelPrescription = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid prescription ID.",
      });
    }

    const prescription = await Prescription.findById(id);

    if (!prescription) {
      return res.status(404).json({
        success: false,
        message: "Prescription not found.",
      });
    }

    if (req.user?.role === "DOCTOR") {
      const doctorId = getAuthenticatedDoctorId(req);

      if (
        !doctorId ||
        prescription.doctorId.toString() !== doctorId.toString()
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You cannot cancel another doctor's prescription.",
        });
      }
    }

    if (prescription.status === "DISPENSED") {
      return res.status(400).json({
        success: false,
        message: "A dispensed prescription cannot be cancelled.",
      });
    }

    if (prescription.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "This prescription is already cancelled.",
      });
    }

    prescription.status = "CANCELLED";

    await prescription.save();

    // Notify administrators about the cancellation.
    emitReportsUpdated(req, "Prescription", "cancelled");

    return res.status(200).json({
      success: true,
      message: "Prescription cancelled successfully.",
      prescription,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  createPrescription,
  getMyPrescriptions,
  getDoctorPrescriptions,
  getPrescriptionById,
  cancelPrescription,
};
