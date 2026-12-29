
const mongoose = require("mongoose");

const Doctor = require("../models/Doctor");
const User = require("../models/User");
const Department = require("../models/Department");
const { hashPassword } = require("../services/auth.service");
const emitReportsUpdated = require("../utils/reportEvents");

// ============================================================
// GENERATE UNIQUE DOCTOR ID
// ============================================================

const generateDoctorId = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const doctorId = `DOC-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const exists = await Doctor.exists({ doctorId });

    if (!exists) return doctorId;
  }

  throw new Error("Unable to generate a unique Doctor ID.");
};

// ============================================================
// REUSABLE POPULATE
// ============================================================

const populateDoctor = (query) =>
  query
    .populate({
      path: "userId",
      select: "name email phone role active",
    })
    .populate({
      path: "departmentId",
      select: "name code description location floor contactNumber active",
    });

// ============================================================
// ADMIN → CREATE DOCTOR
// ============================================================

const createDoctor = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      phone,
      departmentId,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      licenseNumber,
      bio,
      availableForConsultation,
    } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !password ||
      !departmentId ||
      !specialization?.trim() ||
      !qualification?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Name, email, password, department, specialization and qualification are required.",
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
    const parsedFee = Number(consultationFee ?? 0);

    if (
      !Number.isFinite(parsedExperience) ||
      parsedExperience < 0 ||
      !Number.isFinite(parsedFee) ||
      parsedFee < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Experience and consultation fee must be valid non-negative numbers.",
      });
    }

    const normalizedLicense = licenseNumber?.trim();

    if (normalizedLicense) {
      const existingLicense = await Doctor.findOne({
        licenseNumber: normalizedLicense,
      });

      if (existingLicense) {
        return res.status(409).json({
          success: false,
          message: "This medical license number is already registered.",
        });
      }
    }

    const passwordHash = await hashPassword(password);

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone?.trim() || null,
      passwordHash,
      role: "DOCTOR",
      active: true,
    });

    const doctor = await Doctor.create({
      userId: createdUser._id,
      doctorId: await generateDoctorId(),
      departmentId: department._id,
      specialization: specialization.trim(),
      qualification: qualification.trim(),
      experienceYears: parsedExperience,
      consultationFee: parsedFee,
      licenseNumber: normalizedLicense || undefined,
      bio: bio?.trim() || "",
      availableForConsultation:
        availableForConsultation ?? true,
      active: true,
    });

    const result = await populateDoctor(
      Doctor.findById(doctor._id)
    );

    emitReportsUpdated(req, "Doctor", "created");

    return res.status(201).json({
      success: true,
      message: "Doctor account created successfully.",
      doctor: result,
    });
  } catch (error) {
    // Remove orphan user if Doctor creation fails.
    if (createdUser?._id) {
      try {
        await User.deleteOne({ _id: createdUser._id });
      } catch (cleanupError) {
        console.error(
          "Doctor creation cleanup failed:",
          cleanupError.message
        );
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate email, Doctor ID or license number.",
      });
    }

    next(error);
  }
};

// ============================================================
// ADMIN → UPDATE DOCTOR PROFILE
// ============================================================

const updateDoctor = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID.",
      });
    }

    const doctor = await Doctor.findById(id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found.",
      });
    }

    const user = await User.findById(doctor.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Associated doctor user account not found.",
      });
    }

    const {
      name,
      email,
      phone,
      departmentId,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      licenseNumber,
      bio,
      availableForConsultation,
      password,
    } = req.body;

    // Validate personal details.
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
      user.phone = phone?.trim() || null;
    }

    // Validate department.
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

      doctor.departmentId = department._id;
    }

    // Validate professional details.
    if (specialization !== undefined) {
      if (
        typeof specialization !== "string" ||
        !specialization.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Specialization cannot be empty.",
        });
      }

      doctor.specialization = specialization.trim();
    }

    if (qualification !== undefined) {
      if (
        typeof qualification !== "string" ||
        !qualification.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Qualification cannot be empty.",
        });
      }

      doctor.qualification = qualification.trim();
    }

    if (experienceYears !== undefined) {
      const value = Number(experienceYears);

      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({
          success: false,
          message: "Experience must be a valid non-negative number.",
        });
      }

      doctor.experienceYears = value;
    }

    if (consultationFee !== undefined) {
      const value = Number(consultationFee);

      if (!Number.isFinite(value) || value < 0) {
        return res.status(400).json({
          success: false,
          message: "Consultation fee must be a valid non-negative number.",
        });
      }

      doctor.consultationFee = value;
    }

    if (licenseNumber !== undefined) {
      const normalizedLicense = licenseNumber?.trim();

      if (normalizedLicense) {
        const existingLicense = await Doctor.findOne({
          licenseNumber: normalizedLicense,
          _id: { $ne: doctor._id },
        });

        if (existingLicense) {
          return res.status(409).json({
            success: false,
            message: "This medical license number is already registered.",
          });
        }

        doctor.licenseNumber = normalizedLicense;
      } else {
        doctor.licenseNumber = undefined;
      }
    }

    if (bio !== undefined) {
      doctor.bio = bio?.trim() || "";
    }

    if (availableForConsultation !== undefined) {
      if (typeof availableForConsultation !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Availability must be true or false.",
        });
      }

      doctor.availableForConsultation =
        availableForConsultation;
    }

    // Optional admin password change.
    if (password !== undefined && password !== null && password !== "") {
      if (typeof password !== "string" || password.length < 8 || password.length > 128) {
        return res.status(400).json({
          success: false,
          message: "New password must contain 8 to 128 characters.",
        });
      }

      user.passwordHash = await hashPassword(password);
    }

    await user.save();
    await doctor.save();

    const updatedDoctor = await populateDoctor(
      Doctor.findById(doctor._id)
    );

    emitReportsUpdated(req, "Doctor", "updated");

    return res.status(200).json({
      success: true,
      message: "Doctor profile updated successfully.",
      doctor: updatedDoctor,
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
// GET ALL DOCTORS
// ============================================================

const getDoctors = async (req, res, next) => {
  try {
    const { departmentId, search, active } = req.query;

    const filter = {};

    if (active !== undefined) {
      filter.active = active === "true";
    } else {
      filter.active = true;
    }

    if (departmentId) {
      if (!mongoose.Types.ObjectId.isValid(departmentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid department ID",
        });
      }

      filter.departmentId = departmentId;
    }

    const doctors = await populateDoctor(
      Doctor.find(filter).sort({ createdAt: -1 })
    );

    let filteredDoctors = doctors;

    if (search && search.trim()) {
      const searchText = search.trim().toLowerCase();

      filteredDoctors = doctors.filter((doctor) => {
        const doctorName = doctor.userId?.name?.toLowerCase() || "";
        const specialization = doctor.specialization?.toLowerCase() || "";
        const qualification = doctor.qualification?.toLowerCase() || "";
        const doctorId = doctor.doctorId?.toLowerCase() || "";

        return (
          doctorName.includes(searchText) ||
          specialization.includes(searchText) ||
          qualification.includes(searchText) ||
          doctorId.includes(searchText)
        );
      });
    }

    return res.status(200).json({
      success: true,
      count: filteredDoctors.length,
      doctors: filteredDoctors,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET DOCTORS BY DEPARTMENT
// ============================================================

const getDoctorsByDepartment = async (req, res, next) => {
  try {
    const { departmentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID",
      });
    }

    const department = await Department.findOne({
      _id: departmentId,
      active: true,
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found",
      });
    }

    const doctors = await populateDoctor(
      Doctor.find({
        departmentId,
        active: true,
      }).sort({ createdAt: -1 })
    );

    return res.status(200).json({
      success: true,
      count: doctors.length,
      department,
      doctors,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET SINGLE DOCTOR
// ============================================================

const getDoctorById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    const doctor = await populateDoctor(
      Doctor.findOne({
        _id: id,
        active: true,
      })
    );

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    return res.status(200).json({
      success: true,
      doctor,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// ADMIN → UPDATE DOCTOR STATUS
// ============================================================

const updateDoctorStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active, availableForConsultation } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    if (
      active === undefined &&
      availableForConsultation === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a status field to update.",
      });
    }

    if (
      active !== undefined &&
      typeof active !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Active status must be true or false.",
      });
    }

    if (
      availableForConsultation !== undefined &&
      typeof availableForConsultation !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Availability must be true or false.",
      });
    }

    const doctor = await Doctor.findById(id);

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found.",
      });
    }

    if (active !== undefined) {
      const user = await User.findById(doctor.userId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Associated doctor account not found.",
        });
      }

      doctor.active = active;
      user.active = active;

      await user.save();
    }

    if (availableForConsultation !== undefined) {
      doctor.availableForConsultation =
        availableForConsultation;
    }

    await doctor.save();

    emitReportsUpdated(req, "Doctor", "status_updated");

    const updatedDoctor = await populateDoctor(
      Doctor.findById(doctor._id)
    );

    return res.status(200).json({
      success: true,
      message: "Doctor status updated successfully.",
      doctor: updatedDoctor,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDoctor,
  updateDoctor,
  getDoctors,
  getDoctorById,
  getDoctorsByDepartment,
  updateDoctorStatus,
};
