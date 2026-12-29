
const mongoose = require("mongoose");
const Patient = require("../models/Patient");
const User = require("../models/User");
const { hashPassword } = require("../services/auth.service");
const emitReportsUpdated = require("../utils/reportEvents");

function generatePatientId() {
  const timestamp = Date.now().toString().slice(-8);
  return `PAT-${timestamp}`;
}

// ==========================================
// CREATE PATIENT PROFILE
// POST /api/patients
// ==========================================
const createPatient = async (req, res, next) => {
  try {
    const existingPatient = await Patient.findOne({
      userId: req.user._id,
    });

    if (existingPatient) {
      return res.status(409).json({
        success: false,
        message: "Patient profile already exists",
      });
    }

    const patient = await Patient.create({
      userId: req.user._id,
      patientId: generatePatientId(),

      phone: req.body.phone,
      dateOfBirth: req.body.dateOfBirth,
      gender: req.body.gender,
      bloodGroup: req.body.bloodGroup,
      address: req.body.address,
      emergencyContact: req.body.emergencyContact,

      allergies: req.body.allergies || [],
      chronicConditions: req.body.chronicConditions || [],
      currentMedications: req.body.currentMedications || [],

      medicalNotes: req.body.medicalNotes,
      insurance: req.body.insurance,
    });

    // Notify administrators about the new patient.
    emitReportsUpdated(req, "Patient", "created");

    return res.status(201).json({
      success: true,
      message: "Patient profile created successfully",
      patient,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET MY PATIENT PROFILE
// GET /api/patients/me
// ==========================================
const getMyPatientProfile = async (req, res, next) => {
  try {
    const patient = await Patient.findOne({
      userId: req.user._id,
    }).populate(
      "userId",
      "name email phone role active"
    );

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    return res.status(200).json({
      success: true,
      patient,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE MY PATIENT PROFILE
// PATCH /api/patients/me
// ==========================================
const updateMyPatientProfile = async (req, res, next) => {
  try {
    const patient = await Patient.findOne({
      userId: req.user._id,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    // Fields that the patient is allowed to update
    const allowedFields = [
      "dateOfBirth",
      "gender",
      "bloodGroup",
      "phone",
      "address",
      "emergencyContact",
      "allergies",
      "chronicConditions",
      "currentMedications",
      "medicalNotes",
      "insurance",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        patient[field] = req.body[field];
      }
    });

    await patient.save();

    // Notify administrators about the patient profile update.
    emitReportsUpdated(req, "Patient", "updated");

    return res.status(200).json({
      success: true,
      message: "Patient profile updated successfully",
      patient,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// PATIENT DASHBOARD
// GET /api/patients/dashboard
// ==========================================
const getPatientDashboard = async (req, res, next) => {
  try {
    const patient = await Patient.findOne({
      userId: req.user._id,
    }).populate(
      "userId",
      "name email phone role active"
    );

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    return res.status(200).json({
      success: true,

      dashboard: {
        patient: {
          patientId: patient.patientId,

          name: patient.userId.name,
          email: patient.userId.email,

          phone:
            patient.phone ||
            patient.userId.phone,

          dateOfBirth: patient.dateOfBirth,
          gender: patient.gender,
          bloodGroup: patient.bloodGroup,

          address: patient.address,
          emergencyContact: patient.emergencyContact,

          allergies: patient.allergies || [],
          chronicConditions:
            patient.chronicConditions || [],

          currentMedications:
            patient.currentMedications || [],

          active: patient.active,
        },

        statistics: {
          appointments: 0,
          upcomingAppointments: 0,
          medicalRecords: 0,
          labReports: 0,
          prescriptions: 0,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ACTIVE PATIENTS
// GET /api/patients
// Accessible by DOCTOR and ADMIN
// ==========================================
const getPatients = async (req, res, next) => {
  try {
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 100;

    const records = await Patient.find({ active: true })
      .populate({
        path: "userId",
        select: "name email phone role active",
        match: { role: "PATIENT", active: true },
      })
      .select("_id patientId userId phone dateOfBirth gender bloodGroup")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const patients = records
      .filter((patient) => patient.userId)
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
      count: patients.length,
      patients,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================

// ADMIN: CREATE PATIENT ACCOUNT
const createPatientByAdmin = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name, email, password, phone, dateOfBirth, gender,
      bloodGroup, address, emergencyContact, allergies,
      chronicConditions, currentMedications, medicalNotes, insurance,
    } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required.",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 8 and 128 characters.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || null,
      passwordHash: await hashPassword(password),
      role: "PATIENT",
      active: true,
    });

    const patient = await Patient.create({
      userId: createdUser._id,
      patientId: `PAT-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
      phone: phone?.trim() || "",
      dateOfBirth,
      gender,
      bloodGroup,
      address,
      emergencyContact,
      allergies: allergies || [],
      chronicConditions: chronicConditions || [],
      currentMedications: currentMedications || [],
      medicalNotes,
      insurance,
      active: true,
    });

    emitReportsUpdated(req, "Patient", "created");

    const result = await Patient.findById(patient._id)
      .populate("userId", "name email phone role active");

    return res.status(201).json({
      success: true,
      message: "Patient account created successfully.",
      patient: result,
    });
  } catch (error) {
    if (createdUser) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate patient or account information.",
      });
    }

    next(error);
  }
};

// ADMIN: GET ALL PATIENTS
const getAllPatients = async (req, res, next) => {
  try {
    const records = await Patient.find({})
      .populate({
        path: "userId",
        select: "name email phone role active",
        match: { role: "PATIENT" },
      })
      .sort({ createdAt: -1 })
      .lean();

    const patients = records.filter((patient) => patient.userId);

    return res.status(200).json({
      success: true,
      count: patients.length,
      patients,
    });
  } catch (error) {
    next(error);
  }
};

// ADMIN: UPDATE PATIENT
const updatePatient = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Patient ID.",
      });
    }

    const patient = await Patient.findById(id);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const user = await User.findById(patient.userId);

    if (!user || user.role !== "PATIENT") {
      return res.status(404).json({
        success: false,
        message: "Patient account not found.",
      });
    }

    const {
      name, email, phone, password, dateOfBirth, gender, bloodGroup,
      address, emergencyContact, allergies, chronicConditions,
      currentMedications, medicalNotes, insurance,
    } = req.body;

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty.",
        });
      }
      user.name = name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return res.status(400).json({
          success: false,
          message: "Email cannot be empty.",
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const duplicate = await User.exists({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "This email is already registered.",
        });
      }

      user.email = normalizedEmail;
    }

    if (phone !== undefined) {
      user.phone = phone.trim() || null;
      patient.phone = phone.trim();
    }

    if (password) {
      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({
          success: false,
          message: "Password must contain between 8 and 128 characters.",
        });
      }
      user.passwordHash = await hashPassword(password);
    }

    const fields = [
      "dateOfBirth", "gender", "bloodGroup", "address",
      "emergencyContact", "allergies", "chronicConditions",
      "currentMedications", "medicalNotes", "insurance",
    ];

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        patient[field] = req.body[field];
      }
    }

    await user.save();
    await patient.save();

    emitReportsUpdated(req, "Patient", "updated");

    const result = await Patient.findById(patient._id)
      .populate("userId", "name email phone role active");

    return res.status(200).json({
      success: true,
      message: "Patient updated successfully.",
      patient: result,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate patient or account information.",
      });
    }
    next(error);
  }
};

// ADMIN: ACTIVATE / DEACTIVATE PATIENT
const updatePatientStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Patient ID.",
      });
    }

    if (typeof active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Active must be true or false.",
      });
    }

    const patient = await Patient.findById(id);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient not found.",
      });
    }

    const user = await User.findById(patient.userId);

    if (!user || user.role !== "PATIENT") {
      return res.status(404).json({
        success: false,
        message: "Patient account not found.",
      });
    }

    patient.active = active;
    user.active = active;

    await user.save();
    await patient.save();

    emitReportsUpdated(
      req,
      "Patient",
      active ? "activated" : "deactivated"
    );

    return res.status(200).json({
      success: true,
      message: `Patient ${active ? "activated" : "deactivated"} successfully.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPatient,
  getMyPatientProfile,
  updateMyPatientProfile,
  getPatientDashboard,
  getPatients,
  createPatientByAdmin,
  getAllPatients,
  updatePatient,
  updatePatientStatus,
};
