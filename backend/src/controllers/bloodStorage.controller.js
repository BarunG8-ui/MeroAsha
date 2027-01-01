const mongoose = require("mongoose");

const BloodStorage = require("../models/BloodStorage");
const BloodTemperatureLog = require("../models/BloodTemperatureLog");
const BloodTemperatureExcursion = require("../models/BloodTemperatureExcursion");

// Register storage equipment
const createBloodStorage = async (req, res, next) => {
  try {
    const {
      storageCode,
      storageName,
      storageType,
      location,
      minimumTemperature,
      maximumTemperature,
      temperatureUnit,
    } = req.body;

    if (
      !storageCode ||
      !storageName ||
      !storageType ||
      !location ||
      minimumTemperature === undefined ||
      maximumTemperature === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "All required storage details must be provided.",
      });
    }

    if (
      !Number.isFinite(Number(minimumTemperature)) ||
      !Number.isFinite(Number(maximumTemperature)) ||
      Number(minimumTemperature) >= Number(maximumTemperature)
    ) {
      return res.status(400).json({
        success: false,
        message: "Temperature limits must be valid and minimum must be lower than maximum.",
      });
    }

    const storage = await BloodStorage.create({
      storageCode,
      storageName,
      storageType,
      location,
      minimumTemperature: Number(minimumTemperature),
      maximumTemperature: Number(maximumTemperature),
      temperatureUnit: temperatureUnit || "CELSIUS",
      createdBy: req.user.userId,
    });

    return res.status(201).json({
      success: true,
      message: "Blood storage equipment registered successfully.",
      data: storage,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Storage code already exists.",
      });
    }

    next(error);
  }
};

// List and search storage equipment
const getBloodStorages = async (req, res, next) => {
  try {
    const {
      search,
      equipmentStatus,
      active,
      page = 1,
      limit = 20,
    } = req.query;

    const query = {};

    if (search) {
      query.$or = [
        { storageCode: { $regex: search, $options: "i" } },
        { storageName: { $regex: search, $options: "i" } },
        { location: { $regex: search, $options: "i" } },
      ];
    }

    if (equipmentStatus) {
      query.equipmentStatus = equipmentStatus;
    }

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Active filter must be true or false.",
        });
      }

      query.active = active === "true";
    }

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !Number.isSafeInteger(pageNumber) ||
      !Number.isSafeInteger(limitNumber) ||
      pageNumber < 1 ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    const skip = (pageNumber - 1) * limitNumber;

    const [storages, total] = await Promise.all([
      BloodStorage.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNumber),

      BloodStorage.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      data: storages,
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

// Get storage equipment details
const getBloodStorageById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid storage ID.",
      });
    }

    const storage = await BloodStorage.findById(req.params.id);

    if (!storage) {
      return res.status(404).json({
        success: false,
        message: "Storage equipment not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: storage,
    });
  } catch (error) {
    next(error);
  }
};

// Record a temperature reading and create an excursion when out of range
const recordBloodTemperature = async (req, res, next) => {
  try {
    const { temperature, remarks } = req.body;

    if (
      temperature === undefined ||
      !Number.isFinite(Number(temperature))
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid temperature reading is required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid storage ID.",
      });
    }

    const storage = await BloodStorage.findById(req.params.id);

    if (!storage || !storage.active) {
      return res.status(404).json({
        success: false,
        message: "Active storage equipment not found.",
      });
    }

    if (storage.equipmentStatus === "OUT_OF_SERVICE") {
      return res.status(409).json({
        success: false,
        message: "Temperature readings cannot be recorded for equipment out of service.",
      });
    }

    const recordedTemperature = Number(temperature);

    const condition =
      recordedTemperature < storage.minimumTemperature ||
      recordedTemperature > storage.maximumTemperature
        ? "EXCURSION"
        : "NORMAL";

    const log = await BloodTemperatureLog.create({
      storage: storage._id,
      recordedTemperature,
      temperatureUnit: storage.temperatureUnit,
      recordedAt: new Date(),
      recordedBy: req.user.userId,
      condition,
      remarks: remarks || "",
    });

    storage.currentTemperature = recordedTemperature;
    storage.lastTemperatureCheck = log.recordedAt;

    if (condition === "EXCURSION") {
      storage.equipmentStatus = "WARNING";
    }

    storage.updatedBy = req.user.userId;

    await storage.save();

    let excursion = null;

    if (condition === "EXCURSION") {
      excursion = await BloodTemperatureExcursion.create({
        storage: storage._id,
        temperatureLog: log._id,
        observedTemperature: recordedTemperature,
        temperatureUnit: storage.temperatureUnit,
        excursionType:
          recordedTemperature < storage.minimumTemperature
            ? "BELOW_LIMIT"
            : "ABOVE_LIMIT",
        detectedAt: log.recordedAt,
        reportedBy: req.user.userId,
      });
    }

    return res.status(201).json({
      success: true,
      message:
        condition === "EXCURSION"
          ? "Temperature excursion detected. Investigation is required."
          : "Temperature reading recorded successfully.",
      data: {
        temperatureLog: log,
        excursion,
        storage,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get temperature history
const getBloodTemperatureHistory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid storage ID.",
      });
    }

    const storage = await BloodStorage.findById(req.params.id);

    if (!storage) {
      return res.status(404).json({
        success: false,
        message: "Storage equipment not found.",
      });
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    const [logs, total] = await Promise.all([
      BloodTemperatureLog.find({ storage: storage._id })
        .sort({ recordedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),

      BloodTemperatureLog.countDocuments({
        storage: storage._id,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// List temperature excursions
const getBloodTemperatureExcursions = async (req, res, next) => {
  try {
    const { status, storageId } = req.query;

    const query = {};

    if (status) {
      if (
        !["OPEN", "UNDER_INVESTIGATION", "RESOLVED"].includes(status)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid excursion status.",
        });
      }

      query.status = status;
    }

    if (storageId) {
      if (!mongoose.Types.ObjectId.isValid(storageId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid storage ID.",
        });
      }

      query.storage = storageId;
    }

    const excursions = await BloodTemperatureExcursion.find(query)
      .populate("storage", "storageCode storageName location")
      .populate("reportedBy", "name email")
      .sort({ detectedAt: -1 });

    return res.status(200).json({
      success: true,
      data: excursions,
    });
  } catch (error) {
    next(error);
  }
};

const resolveBloodTemperatureExcursion = async (req, res, next) => {
  try {
    const { investigationRemarks, correctiveAction } = req.body;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid excursion ID.",
      });
    }

    if (
      !investigationRemarks?.trim() ||
      !correctiveAction?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Investigation remarks and corrective action are required.",
      });
    }

    const excursion = await BloodTemperatureExcursion.findById(
      req.params.id
    );

    if (!excursion) {
      return res.status(404).json({
        success: false,
        message: "Temperature excursion not found.",
      });
    }

    if (excursion.status === "RESOLVED") {
      return res.status(409).json({
        success: false,
        message: "This excursion has already been resolved.",
      });
    }

    const storage = await BloodStorage.findById(excursion.storage);

    if (!storage || !storage.active) {
      return res.status(404).json({
        success: false,
        message: "Associated active storage equipment not found.",
      });
    }

    if (
      storage.currentTemperature === null ||
      storage.currentTemperature === undefined ||
      storage.currentTemperature < storage.minimumTemperature ||
      storage.currentTemperature > storage.maximumTemperature
    ) {
      return res.status(409).json({
        success: false,
        message:
          "The latest recorded temperature is outside the configured limits. The excursion cannot be resolved.",
      });
    }

    excursion.status = "RESOLVED";
    excursion.investigatedBy = req.user.userId;
    excursion.investigationRemarks = investigationRemarks.trim();
    excursion.correctiveAction = correctiveAction.trim();
    excursion.resolvedBy = req.user.userId;
    excursion.resolvedAt = new Date();

    await excursion.save();

    const unresolvedExcursions =
      await BloodTemperatureExcursion.countDocuments({
        storage: storage._id,
        status: { $in: ["OPEN", "UNDER_INVESTIGATION"] },
      });

    if (unresolvedExcursions === 0 && storage.equipmentStatus === "WARNING") {
      storage.equipmentStatus = "OPERATIONAL";
      storage.updatedBy = req.user.userId;
      await storage.save();
    }

    return res.status(200).json({
      success: true,
      message: "Temperature excursion investigation recorded.",
      data: excursion,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBloodStorage,
  getBloodStorages,
  getBloodStorageById,
  recordBloodTemperature,
  getBloodTemperatureHistory,
  getBloodTemperatureExcursions,
  resolveBloodTemperatureExcursion,
};