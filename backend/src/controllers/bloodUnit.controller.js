const mongoose = require("mongoose");
const BloodUnit = require("../models/BloodUnit");
const BloodStorage = require("../models/BloodStorage");
const BloodStorageMovement = require("../models/BloodStorageMovement");

// Record laboratory verification findings.
const verifyBloodUnit = async (req, res, next) => {
  try {
    const { verificationStatus, verificationRemarks } = req.body;

    if (!["VERIFIED", "FAILED"].includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: "Verification status must be VERIFIED or FAILED.",
      });
    }

    if (!verificationRemarks || !verificationRemarks.trim()) {
      return res.status(400).json({
        success: false,
        message: "Verification remarks are required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID.",
      });
    }

    const unit = await BloodUnit.findById(req.params.id);

    if (!unit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found.",
      });
    }

    if (
      unit.status !== "QUARANTINED" &&
      unit.status !== "UNDER_REVIEW"
    ) {
      return res.status(409).json({
        success: false,
        message: "This blood unit cannot be verified in its current state.",
      });
    }

    if (unit.verificationStatus !== "PENDING") {
      return res.status(409).json({
        success: false,
        message: "This blood unit has already been verified.",
      });
    }

    unit.verificationStatus = verificationStatus;
    unit.verifiedBy = req.user.userId;
    unit.verifiedAt = new Date();
    unit.verificationRemarks = verificationRemarks.trim();
    unit.status =
      verificationStatus === "FAILED"
        ? "REJECTED"
        : "UNDER_REVIEW";

    unit.updatedBy = req.user.userId;

    await unit.save();

    return res.status(200).json({
      success: true,
      message: "Blood unit verification recorded.",
      data: unit,
    });
  } catch (error) {
    next(error);
  }
};

// Authorize release of a verified blood unit.
const releaseBloodUnit = async (req, res, next) => {
  try {
    const { releaseRemarks } = req.body;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood unit ID.",
      });
    }

    if (!releaseRemarks || !releaseRemarks.trim()) {
      return res.status(400).json({
        success: false,
        message: "Release authorization remarks are required.",
      });
    }

    const unit = await BloodUnit.findById(req.params.id);

    if (!unit) {
      return res.status(404).json({
        success: false,
        message: "Blood unit not found.",
      });
    }

    if (
      unit.status !== "UNDER_REVIEW" ||
      unit.verificationStatus !== "VERIFIED"
    ) {
      return res.status(409).json({
        success: false,
        message: "Only successfully verified units under review can be released.",
      });
    }

    if (
      unit.labelVerified !== true ||
      unit.sourceDocumentsVerified !== true ||
      !unit.screeningReportReference
    ) {
      return res.status(409).json({
        success: false,
        message: "Label, source documents, and screening report verification are required.",
      });
    }

    const releasedUnit = await BloodUnit.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "UNDER_REVIEW",
        verificationStatus: "VERIFIED",
        labelVerified: true,
        sourceDocumentsVerified: true,
        screeningReportReference: { $exists: true, $ne: "" },
      },
      {
        $set: {
          status: "AVAILABLE",
          releasedBy: req.user.userId,
          releasedAt: new Date(),
          releaseRemarks: releaseRemarks.trim(),
          updatedBy: req.user.userId,
        },
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!releasedUnit) {
      return res.status(409).json({
        success: false,
        message: "Blood unit release failed. Its status may have changed.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Blood unit release authorization recorded.",
      data: releasedUnit,
    });
  } catch (error) {
    next(error);
  }
};

// Assign or transfer an available blood unit to storage equipment.
const moveBloodUnitStorage = async (req, res, next, movementType) => {
  const session = await mongoose.startSession();

  try {
    const { storageId, movementRemarks } = req.body;
    const { id } = req.params;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(storageId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid blood unit and storage IDs are required.",
      });
    }

    if (!movementRemarks || !movementRemarks.trim()) {
      return res.status(400).json({
        success: false,
        message: "Storage movement remarks are required.",
      });
    }

    let result;

    await session.withTransaction(async () => {
      const unit = await BloodUnit.findById(id).session(session);

      if (!unit) {
        const error = new Error("Blood unit not found.");
        error.statusCode = 404;
        throw error;
      }

      if (unit.status !== "AVAILABLE" || unit.expiryDate <= new Date()) {
        const error = new Error(
          "Only non-expired, released and available blood units can be stored."
        );
        error.statusCode = 409;
        throw error;
      }

      const targetStorage = await BloodStorage.findOne({
        _id: storageId,
        active: true,
        equipmentStatus: "OPERATIONAL",
      }).session(session);

      if (!targetStorage) {
        const error = new Error(
          "Target storage equipment must be active and operational."
        );
        error.statusCode = 409;
        throw error;
      }

      const monitoringIntervalMs =
        targetStorage.temperatureMonitoringIntervalMinutes * 60 * 1000;

      const lastTemperatureCheck = targetStorage.lastTemperatureCheck;

      if (
        !lastTemperatureCheck ||
        !targetStorage.currentTemperature ||
        Date.now() - new Date(lastTemperatureCheck).getTime() >
          monitoringIntervalMs
      ) {
        const error = new Error(
          "Storage temperature reading is missing or overdue. Record a fresh reading before assigning blood."
        );
        error.statusCode = 409;
        throw error;
      }

      if (
        targetStorage.currentTemperature <
          targetStorage.minimumTemperature ||
        targetStorage.currentTemperature >
          targetStorage.maximumTemperature
      ) {
        const error = new Error(
          "Storage temperature is outside its configured limits."
        );
        error.statusCode = 409;
        throw error;
      }

      if (
        !Array.isArray(targetStorage.supportedComponents) ||
        !targetStorage.supportedComponents.includes(unit.componentType)
      ) {
        const error = new Error(
          `This storage equipment is not configured to store ${unit.componentType}.`
        );
        error.statusCode = 409;
        throw error;
      }

      if (movementType === "ASSIGNMENT" && unit.storage) {
        const error = new Error(
          "This blood unit is already assigned to storage."
        );
        error.statusCode = 409;
        throw error;
      }

      if (movementType === "TRANSFER" && !unit.storage) {
        const error = new Error(
          "This blood unit has no existing storage assignment."
        );
        error.statusCode = 409;
        throw error;
      }

      if (
        unit.storage &&
        unit.storage.toString() === targetStorage._id.toString()
      ) {
        const error = new Error(
          "Blood unit is already assigned to this storage equipment."
        );
        error.statusCode = 409;
        throw error;
      }

      const previousStorage = unit.storage || null;

      const updatedUnit = await BloodUnit.findOneAndUpdate(
        {
          _id: unit._id,
          status: "AVAILABLE",
          storage: previousStorage,
          expiryDate: { $gt: new Date() },
        },
        {
          $set: {
            storage: targetStorage._id,
            storageLocation: targetStorage.location,
            updatedBy: req.user.userId,
          },
        },
        {
          returnDocument: "after",
          session,
          runValidators: true,
        }
      );

      if (!updatedUnit) {
        const error = new Error(
          "Storage assignment failed because the blood unit changed. Please retry."
        );
        error.statusCode = 409;
        throw error;
      }

      const movement = await BloodStorageMovement.create(
        [
          {
            bloodUnit: unit._id,
            fromStorage: previousStorage,
            toStorage: targetStorage._id,
            movementType,
            movedBy: req.user.userId,
            movementRemarks: movementRemarks.trim(),
          },
        ],
        { session }
      );

      result = {
        unit: updatedUnit,
        movement: movement[0],
      };
    });

    return res.status(200).json({
      success: true,
      message:
        movementType === "ASSIGNMENT"
          ? "Blood unit storage assignment recorded."
          : "Blood unit storage transfer recorded.",
      data: result,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

const assignBloodUnitStorage = (req, res, next) =>
  moveBloodUnitStorage(req, res, next, "ASSIGNMENT");

const transferBloodUnitStorage = (req, res, next) =>
  moveBloodUnitStorage(req, res, next, "TRANSFER");

module.exports = {
  verifyBloodUnit,
  releaseBloodUnit,
  assignBloodUnitStorage,
  transferBloodUnitStorage,
};
