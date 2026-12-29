
const mongoose = require("mongoose");
const Ambulance = require("../models/Ambulance");
const AmbulanceDriver = require("../models/AmbulanceDriver");

const generateId = (prefix) =>
  `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;

const generateUniqueId = async (Model, field, prefix) => {
  let value;
  let exists = true;

  while (exists) {
    value = generateId(prefix);
    exists = await Model.exists({ [field]: value });
  }

  return value;
};

// CREATE AMBULANCE
const createAmbulance = async (req, res, next) => {
  try {
    const {
      vehicleNumber,
      ambulanceType,
      equipment,
      capacity,
      currentLocation,
    } = req.body || {};

    if (
      typeof vehicleNumber !== "string" ||
      !vehicleNumber.trim() ||
      !ambulanceType
    ) {
      return res.status(400).json({
        success: false,
        message: "Vehicle number and ambulance type are required.",
      });
    }

    const validTypes = [
      "BASIC_LIFE_SUPPORT",
      "ADVANCED_LIFE_SUPPORT",
      "PATIENT_TRANSPORT",
      "NEONATAL",
    ];

    if (!validTypes.includes(ambulanceType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance type.",
      });
    }

    const normalizedVehicleNumber = vehicleNumber.trim().toUpperCase();

    const existing = await Ambulance.findOne({
      vehicleNumber: normalizedVehicleNumber,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Vehicle number already exists.",
      });
    }

    const ambulanceId = await generateUniqueId(
      Ambulance,
      "ambulanceId",
      "AMB"
    );

    const ambulance = await Ambulance.create({
      ambulanceId,
      vehicleNumber: normalizedVehicleNumber,
      ambulanceType,
      equipment: Array.isArray(equipment) ? equipment : [],
      capacity: capacity === undefined ? 1 : capacity,
      currentLocation: currentLocation || {},
    });

    return res.status(201).json({
      success: true,
      message: "Ambulance created successfully.",
      data: ambulance,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL AMBULANCES
const getAmbulances = async (req, res, next) => {
  try {
    const { status, ambulanceType, active } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (ambulanceType) filter.ambulanceType = ambulanceType;

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Invalid active filter.",
        });
      }
      filter.active = active === "true";
    }

    const ambulances = await Ambulance.find(filter)
      .populate("driverId")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: ambulances.length,
      data: ambulances,
    });
  } catch (error) {
    next(error);
  }
};

// GET AVAILABLE AMBULANCES
const getAvailableAmbulances = async (req, res, next) => {
  try {
    const ambulances = await Ambulance.find({
      status: "AVAILABLE",
      active: true,
    })
      .populate("driverId")
      .sort({ createdAt: 1 });

    return res.json({
      success: true,
      count: ambulances.length,
      data: ambulances,
    });
  } catch (error) {
    next(error);
  }
};

// GET AMBULANCE BY ID
const getAmbulanceById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance ID.",
      });
    }

    const ambulance = await Ambulance.findById(id).populate("driverId");

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    return res.json({ success: true, data: ambulance });
  } catch (error) {
    next(error);
  }
};

// UPDATE AMBULANCE
const updateAmbulance = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance ID.",
      });
    }

    const allowedFields = [
      "vehicleNumber",
      "ambulanceType",
      "equipment",
      "capacity",
      "currentLocation",
      "active",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body?.[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (updates.vehicleNumber !== undefined) {
      if (
        typeof updates.vehicleNumber !== "string" ||
        !updates.vehicleNumber.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid vehicle number.",
        });
      }

      updates.vehicleNumber = updates.vehicleNumber.trim().toUpperCase();
    }

    if (
      updates.ambulanceType !== undefined &&
      ![
        "BASIC_LIFE_SUPPORT",
        "ADVANCED_LIFE_SUPPORT",
        "PATIENT_TRANSPORT",
        "NEONATAL",
      ].includes(updates.ambulanceType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance type.",
      });
    }

    const ambulance = await Ambulance.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).populate("driverId");

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    return res.json({
      success: true,
      message: "Ambulance updated successfully.",
      data: ambulance,
    });
  } catch (error) {
    next(error);
  }
};

// ASSIGN DRIVER
const assignDriver = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { driverId } = req.body || {};

    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(driverId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid ambulance and driver IDs are required.",
      });
    }

    const ambulance = await Ambulance.findById(id);
    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    if (!ambulance.active || ambulance.status !== "AVAILABLE") {
      return res.status(409).json({
        success: false,
        message: "Only active, available ambulances can be assigned.",
      });
    }

    const driver = await AmbulanceDriver.findById(driverId);
    if (!driver || !driver.active) {
      return res.status(404).json({
        success: false,
        message: "Active driver not found.",
      });
    }

    if (
      !["AVAILABLE", "ON_DUTY"].includes(driver.availabilityStatus)
    ) {
      return res.status(409).json({
        success: false,
        message: "Driver is not available for assignment.",
      });
    }

    const alreadyAssigned = await Ambulance.findOne({
      driverId: driver._id,
      _id: { $ne: ambulance._id },
      active: true,
    });

    if (alreadyAssigned) {
      return res.status(409).json({
        success: false,
        message: "Driver is already assigned to another ambulance.",
      });
    }

    ambulance.driverId = driver._id;
    await ambulance.save();

    return res.json({
      success: true,
      message: "Driver assigned successfully.",
      data: await ambulance.populate("driverId"),
    });
  } catch (error) {
    next(error);
  }
};

// REMOVE DRIVER
const removeDriver = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance ID.",
      });
    }

    const ambulance = await Ambulance.findById(id);

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    if (["DISPATCHED", "ON_TRIP"].includes(ambulance.status)) {
      return res.status(409).json({
        success: false,
        message: "Cannot remove a driver while the ambulance is on a trip.",
      });
    }

    ambulance.driverId = null;
    await ambulance.save();

    return res.json({
      success: true,
      message: "Driver removed successfully.",
      data: ambulance,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE AMBULANCE STATUS
const updateAmbulanceStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    const allowedStatuses = [
      "AVAILABLE",
      "DISPATCHED",
      "ON_TRIP",
      "RETURNING",
      "MAINTENANCE",
      "UNAVAILABLE",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ambulance status.",
      });
    }

    const ambulance = await Ambulance.findById(id);

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    if (
      ["DISPATCHED", "ON_TRIP"].includes(ambulance.status) &&
      ["AVAILABLE", "MAINTENANCE", "UNAVAILABLE"].includes(status)
    ) {
      return res.status(409).json({
        success: false,
        message: "Update the associated emergency trip before changing this status.",
      });
    }

    ambulance.status = status;
    await ambulance.save();

    return res.json({
      success: true,
      message: "Ambulance status updated successfully.",
      data: ambulance,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE AMBULANCE LOCATION
const updateAmbulanceLocation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { address, latitude, longitude } = req.body || {};

    if (
      latitude !== undefined &&
      (typeof latitude !== "number" || latitude < -90 || latitude > 90)
    ) {
      return res.status(400).json({
        success: false,
        message: "Latitude must be between -90 and 90.",
      });
    }

    if (
      longitude !== undefined &&
      (typeof longitude !== "number" || longitude < -180 || longitude > 180)
    ) {
      return res.status(400).json({
        success: false,
        message: "Longitude must be between -180 and 180.",
      });
    }

    const ambulance = await Ambulance.findById(id);

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found.",
      });
    }

    if (address !== undefined) {
      ambulance.currentLocation.address = address;
    }
    if (latitude !== undefined) {
      ambulance.currentLocation.latitude = latitude;
    }
    if (longitude !== undefined) {
      ambulance.currentLocation.longitude = longitude;
    }

    await ambulance.save();

    return res.json({
      success: true,
      message: "Ambulance location updated successfully.",
      data: ambulance,
    });
  } catch (error) {
    next(error);
  }
};

// CREATE DRIVER
const createDriver = async (req, res, next) => {
  try {
    const {
      name,
      phone,
      licenseNumber,
      licenseExpiryDate,
      address,
      remarks,
    } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof phone !== "string" ||
      !phone.trim() ||
      typeof licenseNumber !== "string" ||
      !licenseNumber.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Driver name, phone and license number are required.",
      });
    }

    const normalizedLicense = licenseNumber.trim().toUpperCase();

    const existing = await AmbulanceDriver.findOne({
      licenseNumber: normalizedLicense,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "License number already exists.",
      });
    }

    const driverId = await generateUniqueId(
      AmbulanceDriver,
      "driverId",
      "DRV"
    );

    const driver = await AmbulanceDriver.create({
      driverId,
      name: name.trim(),
      phone: phone.trim(),
      licenseNumber: normalizedLicense,
      licenseExpiryDate: licenseExpiryDate || null,
      address: address || "",
      remarks: remarks || "",
    });

    return res.status(201).json({
      success: true,
      message: "Driver created successfully.",
      data: driver,
    });
  } catch (error) {
    next(error);
  }
};

// GET DRIVERS
const getDrivers = async (req, res, next) => {
  try {
    const { availabilityStatus, active } = req.query;
    const filter = {};

    if (availabilityStatus) {
      filter.availabilityStatus = availabilityStatus;
    }

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Invalid active filter.",
        });
      }
      filter.active = active === "true";
    }

    const drivers = await AmbulanceDriver.find(filter).sort({
      createdAt: -1,
    });

    return res.json({
      success: true,
      count: drivers.length,
      data: drivers,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE DRIVER
const updateDriver = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid driver ID.",
      });
    }

    const allowedFields = [
      "name",
      "phone",
      "licenseNumber",
      "licenseExpiryDate",
      "address",
      "availabilityStatus",
      "active",
      "remarks",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body?.[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (updates.licenseNumber !== undefined) {
      if (
        typeof updates.licenseNumber !== "string" ||
        !updates.licenseNumber.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid license number.",
        });
      }

      updates.licenseNumber = updates.licenseNumber.trim().toUpperCase();
    }

    const driver = await AmbulanceDriver.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found.",
      });
    }

    return res.json({
      success: true,
      message: "Driver updated successfully.",
      data: driver,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createAmbulance,
  getAmbulances,
  getAvailableAmbulances,
  getAmbulanceById,
  updateAmbulance,
  assignDriver,
  removeDriver,
  updateAmbulanceStatus,
  updateAmbulanceLocation,
  createDriver,
  getDrivers,
  updateDriver,
};
