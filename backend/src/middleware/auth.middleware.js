
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const Nurse = require("../models/Nurse");
const Department = require("../models/Department");

const authenticate = async (req, res, next) => {
  try {
    // =========================================
    // 1. CHECK AUTHORIZATION HEADER
    // =========================================

    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
      });
    }

    const [scheme, token] = authHeader.trim().split(/\s+/);

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({
        success: false,
        message: "Invalid authorization format",
      });
    }

    // =========================================
    // 2. CHECK JWT CONFIGURATION
    // =========================================

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT secret is not configured",
      });
    }

    // =========================================
    // 3. VERIFY JWT
    // =========================================

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token payload",
      });
    }

    // =========================================
    // 4. FETCH USER
    // =========================================

    const user = await User.findById(decoded.userId)
      .select("-passwordHash")
      .lean();

    if (!user) {
      return res.status(401).json({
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

    // =========================================
    // 5. INITIALIZE AUTHENTICATED USER
    // =========================================

    const authenticatedUser = {
      ...user,

      userId: user._id.toString(),
      role: user.role,

      patientId: null,
      patientCode: null,

      doctorId: null,
      doctorCode: null,

      nurseId: null,
      nurseCode: null,

      departmentId: null,
    };

    // =========================================
    // 6. PATIENT AUTHENTICATION
    // =========================================

    if (user.role === "PATIENT") {
      const patient = await Patient.findOne({
        userId: user._id,
        active: true,
      })
        .select("_id patientId")
        .lean();

      if (!patient) {
        return res.status(403).json({
          success: false,
          message: "Active Patient profile not found.",
        });
      }

      authenticatedUser.patientId = patient._id.toString();
      authenticatedUser.patientCode = patient.patientId;
    }

    // =========================================
    // 7. DOCTOR AUTHENTICATION
    // =========================================

    if (user.role === "DOCTOR") {
      const doctor = await Doctor.findOne({
        userId: user._id,
        active: true,
      })
        .select("_id doctorId departmentId")
        .lean();

      if (!doctor) {
        return res.status(403).json({
          success: false,
          message: "Active Doctor profile not found.",
        });
      }

      authenticatedUser.doctorId = doctor._id.toString();
      authenticatedUser.departmentId =
        doctor.departmentId?.toString() || null;
      authenticatedUser.doctorCode = doctor.doctorId;
    }

    // =========================================
    // 8. NURSE AUTHENTICATION
    // =========================================

    if (user.role === "NURSE") {
      const nurse = await Nurse.findOne({
        userId: user._id,
        active: true,
      })
        .select("_id nurseId departmentId")
        .lean();

      if (!nurse) {
        return res.status(403).json({
          success: false,
          message: "Active Nurse profile not found.",
        });
      }

      // Check assigned department
      const department = await Department.findOne({
        _id: nurse.departmentId,
        active: true,
      })
        .select("_id name code")
        .lean();

      if (!department) {
        return res.status(403).json({
          success: false,
          message:
            "Your assigned department is inactive or unavailable.",
        });
      }

      authenticatedUser.nurseId = nurse._id.toString();
      authenticatedUser.nurseCode = nurse.nurseId;

      authenticatedUser.departmentId =
        department._id.toString();

      authenticatedUser.departmentName = department.name;
      authenticatedUser.departmentCode = department.code;
    }

    // =========================================
    // 9. ATTACH USER TO REQUEST
    // =========================================

    req.user = authenticatedUser;

    return next();

  } catch (error) {
    // =========================================
    // 10. JWT ERROR HANDLING
    // =========================================

    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message:
          error.name === "TokenExpiredError"
            ? "Authentication token has expired"
            : "Invalid authentication token",
      });
    }

    return next(error);
  }
};

// =========================================
// EXPORT MIDDLEWARE
// =========================================

authenticate.authenticate = authenticate;

module.exports = authenticate;
module.exports.authenticate = authenticate;
