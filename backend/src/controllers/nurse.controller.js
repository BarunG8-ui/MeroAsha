const mongoose = require("mongoose");

const User = require("../models/User");
const Nurse = require("../models/Nurse");
const Department = require("../models/Department");
const { hashPassword } = require("../services/auth.service");

// Generate a unique Nurse ID
const generateNurseId = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const nurseId = `NUR-${Math.floor(100000 + Math.random() * 900000)}`;

    const exists = await Nurse.exists({ nurseId });

    if (!exists) return nurseId;
  }

  throw new Error("Unable to generate a unique Nurse ID.");
};

// ============================================================
// ADMIN → CREATE NURSE
// ============================================================

const createNurse = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      phone,
      departmentId,
      qualification,
      experienceYears,
      licenseNumber,
    } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !password ||
      !departmentId ||
      !qualification?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Name, email, password, department and qualification are required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const department = await Department.findOne({
      _id: departmentId,
      active: true,
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Active department not found.",
      });
    }

    const parsedExperience = Number(experienceYears ?? 0);

    if (
      !Number.isFinite(parsedExperience) ||
      parsedExperience < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Experience must be a valid non-negative number.",
      });
    }

    const passwordHash = await hashPassword(password);

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || null,
      passwordHash,
      role: "NURSE",
      active: true,
    });

    const nurse = await Nurse.create({
      userId: createdUser._id,
      nurseId: await generateNurseId(),
      departmentId: department._id,
      qualification: qualification.trim(),
      experienceYears: parsedExperience,
      licenseNumber: licenseNumber?.trim() || undefined,
      active: true,
    });

    const result = await Nurse.findById(nurse._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .populate({
        path: "departmentId",
        select: "name code location floor",
      });

    return res.status(201).json({
      success: true,
      message: "Nurse account created successfully.",
      nurse: result,
    });
  } catch (error) {
    // Prevent an orphan User account if Nurse creation fails.
    if (createdUser?._id) {
      try {
        await User.deleteOne({ _id: createdUser._id });
      } catch (cleanupError) {
        console.error(
          "Nurse creation cleanup failed:",
          cleanupError.message
        );
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate email, Nurse ID or license number.",
      });
    }

    next(error);
  }
};


// ============================================================
// NURSE → GET OWN PROFILE
// ============================================================

const getMyNurseProfile = async (req, res, next) => {
  try {
    if (!req.user?.nurseId) {
      return res.status(403).json({
        success: false,
        message: "Nurse profile is not associated with this account.",
      });
    }

    const nurse = await Nurse.findOne({
      _id: req.user.nurseId,
      active: true,
    })
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .populate({
        path: "departmentId",
        select: "name code location floor active",
      });

    if (
      !nurse ||
      !nurse.userId ||
      !nurse.userId.active ||
      !nurse.departmentId ||
      !nurse.departmentId.active
    ) {
      return res.status(403).json({
        success: false,
        message: "Your Nurse account or assigned department is inactive.",
      });
    }

    return res.status(200).json({
      success: true,
      nurse,
    });
  } catch (error) {
    next(error);
  }
};


// ============================================================
// ADMIN → GET ALL NURSES
// ============================================================

const getAllNurses = async (req, res, next) => {
  try {
    const nurses = await Nurse.find()
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .populate({
        path: "departmentId",
        select: "name code location floor active",
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: nurses.length,
      nurses,
    });
  } catch (error) {
    next(error);
  }
};


// ============================================================

// ============================================================
// ADMIN → UPDATE NURSE
// ============================================================

const updateNurse = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Nurse ID.",
      });
    }

    const nurse = await Nurse.findById(id);

    if (!nurse) {
      return res.status(404).json({
        success: false,
        message: "Nurse not found.",
      });
    }

    const user = await User.findById(nurse.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Associated Nurse account not found.",
      });
    }

    const {
      name,
      email,
      phone,
      departmentId,
      qualification,
      experienceYears,
      licenseNumber,
      password,
    } = req.body;

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty.",
        });
      }
      user.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !email.trim()) {
        return res.status(400).json({
          success: false,
          message: "Email cannot be empty.",
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "This email is already registered.",
        });
      }

      user.email = normalizedEmail;
    }

    if (phone !== undefined) {
      user.phone = typeof phone === "string" ? phone.trim() || null : null;
    }

    if (departmentId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(departmentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department ID.",
        });
      }

      const department = await Department.findOne({
        _id: departmentId,
        active: true,
      });

      if (!department) {
        return res.status(404).json({
          success: false,
          message: "Active department not found.",
        });
      }

      nurse.departmentId = department._id;
    }

    if (qualification !== undefined) {
      if (typeof qualification !== "string" || !qualification.trim()) {
        return res.status(400).json({
          success: false,
          message: "Qualification cannot be empty.",
        });
      }

      nurse.qualification = qualification.trim();
    }

    if (experienceYears !== undefined) {
      const value = Number(experienceYears);

      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({
          success: false,
          message: "Experience must be a valid non-negative number.",
        });
      }

      nurse.experienceYears = value;
    }

    if (licenseNumber !== undefined) {
      const normalizedLicense =
        typeof licenseNumber === "string" ? licenseNumber.trim() : "";

      if (normalizedLicense) {
        const existingLicense = await Nurse.findOne({
          licenseNumber: normalizedLicense,
          _id: { $ne: nurse._id },
        });

        if (existingLicense) {
          return res.status(409).json({
            success: false,
            message: "This license number is already registered.",
          });
        }

        nurse.licenseNumber = normalizedLicense;
      } else {
        nurse.licenseNumber = undefined;
      }
    }

    // Optional password change. Blank means keep current password.
    if (password !== undefined && password !== null && password !== "") {
      if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 128
      ) {
        return res.status(400).json({
          success: false,
          message: "New password must contain 8 to 128 characters.",
        });
      }

      user.passwordHash = await hashPassword(password);
    }

    await user.save();
    await nurse.save();

    const updatedNurse = await Nurse.findById(nurse._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .populate({
        path: "departmentId",
        select: "name code location floor active",
      });

    return res.status(200).json({
      success: true,
      message: "Nurse profile updated successfully.",
      nurse: updatedNurse,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate email, Nurse ID or license number.",
      });
    }

    next(error);
  }
};

// ADMIN → UPDATE NURSE STATUS
// ============================================================

const updateNurseStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Nurse ID.",
      });
    }

    if (typeof active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Active status must be true or false.",
      });
    }

    const nurse = await Nurse.findById(id);

    if (!nurse) {
      return res.status(404).json({
        success: false,
        message: "Nurse not found.",
      });
    }

    const user = await User.findById(nurse.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Associated Nurse user account not found.",
      });
    }

    nurse.active = active;
    user.active = active;

    await user.save();
    await nurse.save();

    const updatedNurse = await Nurse.findById(nurse._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .populate({
        path: "departmentId",
        select: "name code location floor active",
      });

    return res.status(200).json({
      success: true,
      message: `Nurse ${active ? "activated" : "deactivated"} successfully.`,
      nurse: updatedNurse,
    });
  } catch (error) {
    next(error);
  }
};


module.exports = {
  createNurse,
  getMyNurseProfile,
  getAllNurses,
  updateNurse,
  updateNurseStatus,
};
