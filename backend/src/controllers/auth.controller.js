
const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");

const {
  hashPassword,
  generateToken,
  comparePassword,
} = require("../services/auth.service");

// ============================================================
// AUTH INPUT VALIDATION HELPERS
// ============================================================

const isValidEmail = (email) => {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
};

const isValidPassword = (password) => {
  return (
    typeof password === "string" &&
    password.length >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72
  );
};

// ============================================================
// HELPER: GENERATE UNIQUE PATIENT ID
// ============================================================

const generatePatientId = async () => {
  let patientId;
  let exists = true;

  while (exists) {
    const randomNumber = Math.floor(
      10000000 + Math.random() * 90000000
    );

    patientId = `PAT-${randomNumber}`;

    exists = await Patient.findOne({ patientId });
  }

  return patientId;
};

// ============================================================
// REGISTER
// Creates User + Patient profile
// ============================================================

const register = async (req, res, next) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      role,
    } = req.body || {};

    // Validate required fields
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required and must be valid strings.",
      });
    }

    // Validate name
    const normalizedName = name.trim();

    if (normalizedName.length < 2 || normalizedName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name must contain between 2 and 100 characters.",
      });
    }

    // Normalize and validate email
    const normalizedEmail = email.trim().toLowerCase();

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    // Validate password
    if (!isValidPassword(password)) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters and cannot exceed 72 UTF-8 bytes.",
      });
    }

    // Validate optional phone
    if (
      phone !== undefined &&
      phone !== null &&
      (typeof phone !== "string" || phone.trim().length > 20)
    ) {
      return res.status(400).json({
        success: false,
        message: "Phone number must be a valid string of at most 20 characters.",
      });
    }

    // Public registration only for patients
    if (role !== undefined && role !== "PATIENT") {
      return res.status(403).json({
        success: false,
        message: "Public registration is only available for patients.",
      });
    }

    // Check existing user
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create User account
    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      phone: phone ? phone.trim() : null,
      passwordHash,
      role: "PATIENT",
    });

    // Create Patient profile
    const patientId = await generatePatientId();

    const patient = await Patient.create({
      userId: user._id,
      patientId,
      phone: user.phone || null,
      active: true,
    });

    return res.status(201).json({
      success: true,
      message: "Patient registration successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        patientId: patient.patientId,
        active: user.active,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// LOGIN
// ============================================================

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    // Validate input types
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required and must be valid strings.",
      });
    }

    // Validate email format
    const normalizedEmail = email.trim().toLowerCase();

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    // Prevent oversized password inputs
    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({
        success: false,
        message: "Invalid password length.",
      });
    }

    // Find user and explicitly include password hash
    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+passwordHash");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // Check account status
    if (!user.active) {
      return res.status(403).json({
        success: false,
        message: "User account is inactive.",
      });
    }

    // Verify password
    const isMatch = await comparePassword(
      password,
      user.passwordHash
    );

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // Update last login
    user.lastLoginAt = new Date();
    await user.save();

    // Generate JWT
    const token = generateToken(user);

    // Find patient ID
    let patientId = null;

    if (user.role === "PATIENT") {
      const patient = await Patient.findOne({
        userId: user._id,
      });

      if (patient) {
        patientId = patient.patientId;
      }
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        patientId,
        active: user.active,
        lastLoginAt: user.lastLoginAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET CURRENT USER
// GET /api/auth/me
// ============================================================

const getCurrentUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!user.active) {
      return res.status(403).json({
        success: false,
        message: "User account is inactive",
      });
    }

    let patientId = null;
    let doctorProfile = null;

    // --------------------------------------------------------
    // PATIENT PROFILE
    // --------------------------------------------------------

    if (user.role === "PATIENT") {
      const patient = await Patient.findOne({
        userId: user._id,
      });

      if (patient) {
        patientId = patient.patientId;
      }
    }

    // --------------------------------------------------------
    // DOCTOR PROFILE AND DEPARTMENT
    // --------------------------------------------------------

    if (user.role === "DOCTOR") {
      const doctor = await Doctor.findOne({
        userId: user._id,
      }).populate(
        "departmentId",
        "name code description"
      );

      if (doctor) {
        doctorProfile = {
          id: doctor._id,
          doctorId: doctor.doctorId,
          specialization: doctor.specialization,
          qualification: doctor.qualification,

          department: doctor.departmentId
            ? {
                id: doctor.departmentId._id,
                name: doctor.departmentId.name,
                code: doctor.departmentId.code,
                description: doctor.departmentId.description,
              }
            : null,
        };
      }
    }

    // --------------------------------------------------------
    // RESPONSE
    // --------------------------------------------------------

    return res.status(200).json({
      success: true,

      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,

        patientId,
        doctor: doctorProfile,

        active: user.active,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// EXPORT CONTROLLERS
// ============================================================

module.exports = {
  register,
  login,
  getCurrentUser,
};
