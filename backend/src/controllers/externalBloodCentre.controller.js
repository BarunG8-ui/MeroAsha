
const ExternalBloodCentre = require("../models/ExternalBloodCentre");

// =========================================
// REGISTER EXTERNAL BLOOD CENTRE
// =========================================

const createExternalBloodCentre = async (req, res, next) => {
  try {
    const {
      centreName,
      registrationNumber,
      licenseNumber,
      licenseValidUntil,
      contactPerson,
      email,
      phone,
      address,
    } = req.body;

    if (
      !centreName ||
      !registrationNumber ||
      !licenseNumber ||
      !licenseValidUntil ||
      !contactPerson ||
      !email ||
      !phone ||
      !address?.street ||
      !address?.city ||
      !address?.state ||
      !address?.country
    ) {
      return res.status(400).json({
        success: false,
        message: "All required centre and address details must be provided.",
      });
    }

    const validUntil = new Date(licenseValidUntil);

    if (Number.isNaN(validUntil.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid license expiry date.",
      });
    }

    if (validUntil <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "License validity date must be in the future.",
      });
    }

    const normalizedRegistration = registrationNumber.trim().toUpperCase();
    const normalizedLicense = licenseNumber.trim().toUpperCase();

    const existingCentre = await ExternalBloodCentre.findOne({
      $or: [
        { registrationNumber: normalizedRegistration },
        { licenseNumber: normalizedLicense },
      ],
    });

    if (existingCentre) {
      return res.status(409).json({
        success: false,
        message: "A centre with this registration or license number already exists.",
      });
    }

    const centre = await ExternalBloodCentre.create({
      centreName,
      registrationNumber: normalizedRegistration,
      licenseNumber: normalizedLicense,
      licenseValidUntil: validUntil,
      contactPerson,
      email,
      phone,
      address,
      createdBy: req.user.userId,
    });

    return res.status(201).json({
      success: true,
      message: "External blood centre registered successfully. Verification is pending.",
      data: centre,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Registration or license number already exists.",
      });
    }

    next(error);
  }
};

// =========================================
// GET ALL EXTERNAL BLOOD CENTRES
// =========================================

const getExternalBloodCentres = async (req, res, next) => {
  try {
    const {
      search,
      verificationStatus,
      active,
      page = 1,
      limit = 20,
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !Number.isSafeInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isSafeInteger(limitNumber) ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 100.",
      });
    }

    const filter = {};

    if (search?.trim()) {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { centreName: { $regex: escapedSearch, $options: "i" } },
        { registrationNumber: { $regex: escapedSearch, $options: "i" } },
        { licenseNumber: { $regex: escapedSearch, $options: "i" } },
        { "address.city": { $regex: escapedSearch, $options: "i" } },
      ];
    }

    if (verificationStatus) {
      const allowedStatuses = ["PENDING", "VERIFIED", "REJECTED", "EXPIRED"];

      if (!allowedStatuses.includes(verificationStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid verification status.",
        });
      }

      filter.verificationStatus = verificationStatus;
    }

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Active filter must be true or false.",
        });
      }

      filter.active = active === "true";
    }

    const skip = (pageNumber - 1) * limitNumber;

    const [centres, total] = await Promise.all([
      ExternalBloodCentre.find(filter)
        .populate("createdBy", "name email")
        .populate("verifiedBy", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      ExternalBloodCentre.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: centres,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// GET EXTERNAL BLOOD CENTRE BY ID
// =========================================

const getExternalBloodCentreById = async (req, res, next) => {
  try {
    const centre = await ExternalBloodCentre.findById(req.params.id)
      .populate("createdBy", "name email")
      .populate("verifiedBy", "name email")
      .populate("updatedBy", "name email");

    if (!centre) {
      return res.status(404).json({
        success: false,
        message: "External blood centre not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: centre,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// UPDATE EXTERNAL BLOOD CENTRE
// =========================================

const updateExternalBloodCentre = async (req, res, next) => {
  try {
    const allowedFields = [
      "centreName",
      "contactPerson",
      "email",
      "phone",
      "address",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid update fields provided.",
      });
    }

    const centre = await ExternalBloodCentre.findById(req.params.id);

    if (!centre) {
      return res.status(404).json({
        success: false,
        message: "External blood centre not found.",
      });
    }

    if (centre.verificationStatus === "VERIFIED") {
      return res.status(409).json({
        success: false,
        message: "Verified centre details cannot be edited directly. Reverification is required.",
      });
    }

    Object.assign(centre, updates);
    centre.updatedBy = req.user.userId;

    await centre.save();

    return res.status(200).json({
      success: true,
      message: "External blood centre updated successfully.",
      data: centre,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// VERIFY OR REJECT EXTERNAL BLOOD CENTRE
// =========================================

const verifyExternalBloodCentre = async (req, res, next) => {
  try {
    const { verificationStatus, verificationRemarks } = req.body;

    if (!["VERIFIED", "REJECTED"].includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: "Verification status must be VERIFIED or REJECTED.",
      });
    }

    const centre = await ExternalBloodCentre.findById(req.params.id);

    if (!centre) {
      return res.status(404).json({
        success: false,
        message: "External blood centre not found.",
      });
    }

    if (!centre.active) {
      return res.status(409).json({
        success: false,
        message: "Inactive centre cannot be verified.",
      });
    }

    if (centre.verificationStatus === "VERIFIED") {
      return res.status(409).json({
        success: false,
        message: "This centre is already verified.",
      });
    }

    if (centre.licenseValidUntil <= new Date()) {
      centre.verificationStatus = "EXPIRED";
      centre.verifiedBy = null;
      centre.verifiedAt = null;
      await centre.save();

      return res.status(409).json({
        success: false,
        message: "The centre license has expired and cannot be verified.",
      });
    }

    centre.verificationStatus = verificationStatus;
    centre.verificationRemarks = verificationRemarks || "";
    centre.verifiedBy = req.user.userId;
    centre.verifiedAt = new Date();
    centre.updatedBy = req.user.userId;

    await centre.save();

    return res.status(200).json({
      success: true,
      message: `External blood centre ${verificationStatus.toLowerCase()} successfully.`,
      data: centre,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// ACTIVATE OR DEACTIVATE CENTRE
// =========================================

const updateExternalBloodCentreStatus = async (req, res, next) => {
  try {
    const { active } = req.body;

    if (typeof active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Active must be a boolean value.",
      });
    }

    const centre = await ExternalBloodCentre.findById(req.params.id);

    if (!centre) {
      return res.status(404).json({
        success: false,
        message: "External blood centre not found.",
      });
    }

    centre.active = active;
    centre.updatedBy = req.user.userId;

    await centre.save();

    return res.status(200).json({
      success: true,
      message: `External blood centre ${active ? "activated" : "deactivated"} successfully.`,
      data: centre,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createExternalBloodCentre,
  getExternalBloodCentres,
  getExternalBloodCentreById,
  updateExternalBloodCentre,
  verifyExternalBloodCentre,
  updateExternalBloodCentreStatus,
};
