const mongoose = require("mongoose");

const User = require("../models/User");
const PharmacyStaff = require("../models/PharmacyStaff");
const { hashPassword } = require("../services/auth.service");

// Generate a unique Pharmacy Staff ID
const generatePharmacyStaffId = async (role) => {
  const prefix =
    role === "PHARMACIST" ? "PHA" : "PHR";

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const pharmacyStaffId =
      `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;

    const exists = await PharmacyStaff.exists({
      pharmacyStaffId,
    });

    if (!exists) return pharmacyStaffId;
  }

  throw new Error("Unable to generate a unique Pharmacy Staff ID.");
};

// ============================================================
// ADMIN → CREATE PHARMACY STAFF
// ============================================================

const createPharmacyStaff = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      phone,
      role,
      qualification,
      experienceYears,
      licenseNumber,
    } = req.body;

    const allowedRoles = [
      "PHARMACIST",
      "PHARMACY_RECEPTIONIST",
    ];

    if (
      !name?.trim() ||
      !email?.trim() ||
      !password ||
      !role
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and pharmacy role are required.",
      });
    }

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Pharmacy staff role.",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must contain 8 to 128 characters.",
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

    const normalizedLicense =
      typeof licenseNumber === "string"
        ? licenseNumber.trim()
        : "";

    if (normalizedLicense) {
      const existingLicense = await PharmacyStaff.findOne({
        licenseNumber: normalizedLicense,
      });

      if (existingLicense) {
        return res.status(409).json({
          success: false,
          message: "This license number is already registered.",
        });
      }
    }

    const passwordHash = await hashPassword(password);

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || null,
      passwordHash,
      role,
      active: true,
    });

    const pharmacyStaff = await PharmacyStaff.create({
      userId: createdUser._id,
      pharmacyStaffId: await generatePharmacyStaffId(role),
      qualification: qualification?.trim() || "",
      experienceYears: parsedExperience,
      licenseNumber: normalizedLicense || undefined,
      active: true,
    });

    const result = await PharmacyStaff.findById(pharmacyStaff._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      });

    return res.status(201).json({
      success: true,
      message: "Pharmacy staff account created successfully.",
      pharmacyStaff: result,
    });

  } catch (error) {
    // Remove the User account if Pharmacy profile creation fails.
    if (createdUser?._id) {
      try {
        await User.deleteOne({ _id: createdUser._id });
      } catch (cleanupError) {
        console.error(
          "Pharmacy staff cleanup failed:",
          cleanupError.message
        );
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate email, Pharmacy Staff ID or license number.",
      });
    }

    next(error);
  }
};

// ============================================================
// ADMIN → GET ALL PHARMACY STAFF
// ============================================================

const getAllPharmacyStaff = async (req, res, next) => {
  try {
    const pharmacyStaff = await PharmacyStaff.find()
      .populate({
        path: "userId",
        select: "name email phone role active",
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: pharmacyStaff.length,
      pharmacyStaff,
    });

  } catch (error) {
    next(error);
  }
};

// ============================================================
// ADMIN → UPDATE PHARMACY STAFF
// ============================================================

const updatePharmacyStaff = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Pharmacy Staff ID.",
      });
    }

    const pharmacyStaff = await PharmacyStaff.findById(id);

    if (!pharmacyStaff) {
      return res.status(404).json({
        success: false,
        message: "Pharmacy staff not found.",
      });
    }

    const user = await User.findById(pharmacyStaff.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Associated Pharmacy account not found.",
      });
    }

    const {
      name,
      email,
      phone,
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
      user.phone =
        typeof phone === "string" ? phone.trim() || null : null;
    }

    if (qualification !== undefined) {
      if (typeof qualification !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid qualification.",
        });
      }

      pharmacyStaff.qualification = qualification.trim();
    }

    if (experienceYears !== undefined) {
      const value = Number(experienceYears);

      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({
          success: false,
          message: "Experience must be a valid non-negative number.",
        });
      }

      pharmacyStaff.experienceYears = value;
    }

    if (licenseNumber !== undefined) {
      const normalizedLicense =
        typeof licenseNumber === "string"
          ? licenseNumber.trim()
          : "";

      if (normalizedLicense) {
        const existingLicense = await PharmacyStaff.findOne({
          licenseNumber: normalizedLicense,
          _id: { $ne: pharmacyStaff._id },
        });

        if (existingLicense) {
          return res.status(409).json({
            success: false,
            message: "This license number is already registered.",
          });
        }

        pharmacyStaff.licenseNumber = normalizedLicense;
      } else {
        pharmacyStaff.licenseNumber = undefined;
      }
    }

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
    await pharmacyStaff.save();

    const updatedStaff = await PharmacyStaff.findById(pharmacyStaff._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      });

    return res.status(200).json({
      success: true,
      message: "Pharmacy staff profile updated successfully.",
      pharmacyStaff: updatedStaff,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate email or license number.",
      });
    }

    next(error);
  }
};

// ============================================================
// ADMIN → UPDATE PHARMACY STAFF STATUS
// ============================================================

const updatePharmacyStaffStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Pharmacy Staff ID.",
      });
    }

    if (typeof active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Active status must be true or false.",
      });
    }

    const pharmacyStaff = await PharmacyStaff.findById(id);

    if (!pharmacyStaff) {
      return res.status(404).json({
        success: false,
        message: "Pharmacy staff not found.",
      });
    }

    const user = await User.findById(pharmacyStaff.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Associated Pharmacy user account not found.",
      });
    }

    pharmacyStaff.active = active;
    user.active = active;

    await user.save();
    await pharmacyStaff.save();

    const updatedStaff = await PharmacyStaff.findById(pharmacyStaff._id)
      .populate({
        path: "userId",
        select: "name email phone role active",
      });

    return res.status(200).json({
      success: true,
      message: `Pharmacy staff ${active ? "activated" : "deactivated"} successfully.`,
      pharmacyStaff: updatedStaff,
    });

  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPharmacyStaff,
  getAllPharmacyStaff,
  updatePharmacyStaff,
  updatePharmacyStaffStatus,
};
