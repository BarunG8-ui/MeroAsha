
const mongoose = require("mongoose");

const Consultation = require("../models/Consultation");
const Appointment = require("../models/Appointment");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");

// ============================================================
// GENERATE UNIQUE CONSULTATION ID
// ============================================================

const generateConsultationId = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const consultationId = `CON-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const exists = await Consultation.exists({ consultationId });

    if (!exists) return consultationId;
  }

  throw new Error("Unable to generate a unique consultation ID.");
};

// ============================================================
// HELPER FUNCTIONS
// ============================================================

const normalizeText = (value) =>
  value === undefined || value === null
    ? undefined
    : String(value).trim();

const numberOrNull = (value, fieldName) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(
      `${fieldName} must be a valid non-negative number.`
    );
  }

  return number;
};

const normalizeVitalSigns = (input = {}) => ({
  bloodPressure: String(input.bloodPressure ?? "").trim(),
  temperature: numberOrNull(input.temperature, "Temperature"),
  heartRate: numberOrNull(input.heartRate, "Heart rate"),
  respiratoryRate: numberOrNull(
    input.respiratoryRate,
    "Respiratory rate"
  ),
  oxygenSaturation: numberOrNull(
    input.oxygenSaturation,
    "Oxygen saturation"
  ),
  weight: numberOrNull(input.weight, "Weight"),
  height: numberOrNull(input.height, "Height"),
});

// ============================================================
// POPULATE CONSULTATION DETAILS
// ============================================================

const populateConsultation = (query) =>
  query
    .populate(
      "patientId",
      "patientId dateOfBirth gender bloodGroup phone address allergies chronicConditions"
    )
    .populate({
      path: "doctorId",
      select:
        "doctorId specialization qualification consultationFee userId",
      populate: {
        path: "userId",
        select: "name fullName firstName lastName email phone",
      },
    })
    .populate("departmentId", "name code location floor")
    .populate(
      "appointmentId",
      "appointmentId appointmentDate timeSlot reason notes status"
    );

// ============================================================
// FIND APPOINTMENT BY MONGODB ID OR PUBLIC APPOINTMENT ID
// ============================================================

const findAppointmentByIdentifier = async (identifier) => {
  if (identifier === undefined || identifier === null) {
    return null;
  }

  const value = String(identifier).trim();

  if (!value) return null;

  if (mongoose.isValidObjectId(value)) {
    const appointment = await Appointment.findById(value);

    if (appointment) return appointment;
  }

  return Appointment.findOne({ appointmentId: value });
};

// ============================================================
// ERROR HANDLER
// ============================================================

const sendError = (res, error, next) => {
  if (
    error.message &&
    /must be a valid non-negative number/.test(error.message)
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return next(error);
};

// ============================================================
// CONSULTATION ACCESS CONTROL
//
// ADMIN: Can view all consultations.
// DOCTOR: Can view consultations assigned to them.
// PATIENT: Can view only their own consultations.
// OTHER ROLES: Access denied.
// ============================================================

const canViewConsultation = async (req, consultation, res) => {
  const role = String(req.user?.role || "").toUpperCase();
  const userId = req.user?._id || req.user?.userId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required.",
    });

    return false;
  }

  if (role === "ADMIN") {
    return true;
  }

  if (role === "PATIENT") {
    const patient = await Patient.findOne({
      userId,
      active: true,
    });

    if (
      patient &&
      String(consultation.patientId) === String(patient._id)
    ) {
      return true;
    }
  }

  if (role === "DOCTOR") {
    const doctor = await Doctor.findOne({
      userId,
      active: true,
    });

    if (
      doctor &&
      String(consultation.doctorId) === String(doctor._id)
    ) {
      return true;
    }
  }

  res.status(403).json({
    success: false,
    message: "You are not authorized to view this consultation.",
  });

  return false;
};

// ============================================================
// CREATE / START CONSULTATION
// POST /api/consultations
// ============================================================

const createConsultation = async (req, res, next) => {
  try {
    const {
      appointmentId,
      symptoms,
      diagnosis,
      clinicalNotes,
      treatmentPlan,
    } = req.body;

    if (!appointmentId) {
      return res.status(400).json({
        success: false,
        message: "Appointment ID is required.",
      });
    }

    const appointment = await findAppointmentByIdentifier(
      appointmentId
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found.",
      });
    }

    if (
      ["CANCELLED", "COMPLETED", "NO_SHOW"].includes(
        appointment.status
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A cancelled, completed, or missed appointment cannot start a consultation.",
      });
    }

    // A doctor can only create a consultation for their own appointment.
    if (String(req.user?.role).toUpperCase() === "DOCTOR") {
      const userId = req.user?._id || req.user?.userId;

      const doctor = await Doctor.findOne({
        userId,
        active: true,
      });

      if (
        !doctor ||
        String(appointment.doctorId) !== String(doctor._id)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to consult this appointment.",
        });
      }
    }

    const existing = await Consultation.findOne({
      appointmentId: appointment._id,
    });

    if (existing) {
      return res.status(200).json({
        success: true,
        message: "An existing consultation was loaded.",
        consultation: await populateConsultation(
          Consultation.findById(existing._id)
        ),
      });
    }

    const vitalSigns = normalizeVitalSigns(
      req.body.vitals ?? req.body.vitalSigns ?? {}
    );

    const consultation = await Consultation.create({
      consultationId: await generateConsultationId(),
      appointmentId: appointment._id,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      departmentId: appointment.departmentId,
      symptoms: normalizeText(symptoms) ?? "",
      diagnosis: normalizeText(diagnosis) ?? "",
      clinicalNotes: normalizeText(clinicalNotes) ?? "",
      treatmentPlan: normalizeText(treatmentPlan) ?? "",
      vitalSigns,
      status: "IN_PROGRESS",
      startedAt: new Date(),
    });

    appointment.status = "IN_CONSULTATION";
    appointment.consultationStartedAt = new Date();

    await appointment.save();

    return res.status(201).json({
      success: true,
      message: "Consultation started and saved successfully.",
      consultation: await populateConsultation(
        Consultation.findById(consultation._id)
      ),
    });
  } catch (error) {
    return sendError(res, error, next);
  }
};

// ============================================================
// GET CONSULTATION BY APPOINTMENT
// GET /api/consultations/by-appointment/:appointmentId
// ============================================================

const getConsultationByAppointment = async (req, res, next) => {
  try {
    const appointment = await findAppointmentByIdentifier(
      req.params.appointmentId
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found.",
      });
    }

    const consultation = await Consultation.findOne({
      appointmentId: appointment._id,
    });

    if (!consultation) {
      return res.status(404).json({
        success: false,
        message: "Consultation not found.",
      });
    }

    const authorized = await canViewConsultation(
      req,
      consultation,
      res
    );

    if (!authorized) return;

    const populatedConsultation = await populateConsultation(
      Consultation.findById(consultation._id)
    );

    return res.status(200).json({
      success: true,
      consultation: populatedConsultation,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// GET CONSULTATION BY MONGODB CONSULTATION ID
// GET /api/consultations/:id
// ============================================================

const getConsultationById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid consultation ID.",
      });
    }

    const consultation = await Consultation.findById(id);

    if (!consultation) {
      return res.status(404).json({
        success: false,
        message: "Consultation not found.",
      });
    }

    const authorized = await canViewConsultation(
      req,
      consultation,
      res
    );

    if (!authorized) return;

    const populatedConsultation = await populateConsultation(
      Consultation.findById(id)
    );

    return res.status(200).json({
      success: true,
      consultation: populatedConsultation,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// UPDATE CONSULTATION
// PATCH /api/consultations/:id
// ============================================================

const updateConsultation = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid consultation ID.",
      });
    }

    const consultation = await Consultation.findById(id);

    if (!consultation) {
      return res.status(404).json({
        success: false,
        message: "Consultation not found.",
      });
    }

    if (consultation.status !== "IN_PROGRESS") {
      return res.status(400).json({
        success: false,
        message: "Only an in-progress consultation can be modified.",
      });
    }

    // Prevent doctors from modifying another doctor's consultation.
    if (String(req.user?.role).toUpperCase() === "DOCTOR") {
      const userId = req.user?._id || req.user?.userId;

      const doctor = await Doctor.findOne({
        userId,
        active: true,
      });

      if (
        !doctor ||
        String(consultation.doctorId) !== String(doctor._id)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to update this consultation.",
        });
      }
    }

    for (const field of [
      "symptoms",
      "diagnosis",
      "clinicalNotes",
      "treatmentPlan",
    ]) {
      if (req.body[field] !== undefined) {
        consultation[field] = normalizeText(req.body[field]) ?? "";
      }
    }

    const incomingVitals = req.body.vitalSigns ?? req.body.vitals;

    if (incomingVitals !== undefined) {
      const existingVitals =
        consultation.vitalSigns?.toObject?.() ||
        consultation.vitalSigns ||
        {};

      consultation.vitalSigns = normalizeVitalSigns({
        ...existingVitals,
        ...incomingVitals,
      });
    }

    await consultation.save();

    return res.status(200).json({
      success: true,
      message: "Consultation updated successfully.",
      consultation: await populateConsultation(
        Consultation.findById(consultation._id)
      ),
    });
  } catch (error) {
    return sendError(res, error, next);
  }
};

// ============================================================
// COMPLETE CONSULTATION
// PATCH /api/consultations/:id/complete
// ============================================================

const completeConsultation = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid consultation ID.",
      });
    }

    const consultation = await Consultation.findById(id);

    if (!consultation) {
      return res.status(404).json({
        success: false,
        message: "Consultation not found.",
      });
    }

    if (consultation.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message: "Consultation is already completed.",
      });
    }

    if (consultation.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "A cancelled consultation cannot be completed.",
      });
    }

    // Doctors can complete only their assigned consultations.
    if (String(req.user?.role).toUpperCase() === "DOCTOR") {
      const userId = req.user?._id || req.user?.userId;

      const doctor = await Doctor.findOne({
        userId,
        active: true,
      });

      if (
        !doctor ||
        String(consultation.doctorId) !== String(doctor._id)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to complete this consultation.",
        });
      }
    }

    consultation.status = "COMPLETED";
    consultation.completedAt = new Date();

    await consultation.save();

    const appointment = await Appointment.findById(
      consultation.appointmentId
    );

    if (appointment) {
      appointment.status = "COMPLETED";
      appointment.completedAt = new Date();

      await appointment.save();
    }

    return res.status(200).json({
      success: true,
      message: "Consultation completed successfully.",
      consultation: await populateConsultation(
        Consultation.findById(consultation._id)
      ),
      appointment,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// PATIENT CONSULTATION HISTORY
// GET /api/consultations/my
// ============================================================

const getPatientConsultations = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?._id;

    const patient = await Patient.findOne({
      userId,
      active: true,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const consultations = await populateConsultation(
      Consultation.find({
        patientId: patient._id,
      }).sort({ createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      count: consultations.length,
      consultations,
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================
// EXPORT CONTROLLERS
// ============================================================

module.exports = {
  createConsultation,
  getConsultationByAppointment,
  getConsultationById,
  updateConsultation,
  completeConsultation,
  getPatientConsultations,
};
