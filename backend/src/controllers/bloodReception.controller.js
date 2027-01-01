
const mongoose = require("mongoose");

const BloodSupply = require("../models/BloodSupply");
const BloodReception = require("../models/BloodReception");
const BloodUnit = require("../models/BloodUnit");

const generateReceptionId = () => {
  return `REC-${new mongoose.Types.ObjectId()
    .toString()
    .slice(-10)
    .toUpperCase()}`;
};

const isValidDate = (value) => {
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
};

// =========================================
// RECEIVE DISPATCHED BLOOD SUPPLY
// =========================================

const receiveBloodSupply = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const {
      items,
      transportTemperature,
      temperatureUnit = "CELSIUS",
      temperatureCondition = "NOT_RECORDED",
      sealCondition = "NOT_VERIFIED",
      documentsVerified = false,
      documentReference = "",
      remarks = "",
    } = req.body;

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood supply ID.",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one reception item is required.",
      });
    }

    if (
      !["CELSIUS", "FAHRENHEIT"].includes(temperatureUnit) ||
      !["ACCEPTABLE", "EXCURSION", "NOT_RECORDED"].includes(
        temperatureCondition
      ) ||
      !["INTACT", "DAMAGED", "NOT_VERIFIED"].includes(sealCondition)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid transport condition details.",
      });
    }

    if (
      transportTemperature !== undefined &&
      transportTemperature !== null &&
      !Number.isFinite(Number(transportTemperature))
    ) {
      return res.status(400).json({
        success: false,
        message: "Transport temperature must be a valid number.",
      });
    }

    if (typeof documentsVerified !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "documentsVerified must be a boolean.",
      });
    }

    const seenItemIds = new Set();

    for (const item of items) {
      if (
        !item.supplyItemId ||
        !mongoose.isValidObjectId(item.supplyItemId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Every reception item must have a valid supplyItemId.",
        });
      }

      const itemId = item.supplyItemId.toString();

      if (seenItemIds.has(itemId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate supply items are not allowed.",
        });
      }

      seenItemIds.add(itemId);

      if (
        !Number.isSafeInteger(item.unitsReceived) ||
        item.unitsReceived < 0 ||
        !Number.isSafeInteger(item.unitsRejected ?? 0) ||
        (item.unitsRejected ?? 0) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Received and rejected quantities must be non-negative integers.",
        });
      }

      if (
        !Array.isArray(item.units) ||
        item.units.length !== item.unitsReceived
      ) {
        return res.status(400).json({
          success: false,
          message:
            "The number of individual unit records must equal unitsReceived.",
        });
      }

      for (const unit of item.units) {
        if (
          !unit.unitNumber?.trim() ||
          !isValidDate(unit.collectionDate) ||
          !isValidDate(unit.expiryDate)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Every received unit needs a unit number, collection date and expiry date.",
          });
        }

        if (new Date(unit.expiryDate) <= new Date()) {
          return res.status(400).json({
            success: false,
            message: `Blood unit ${unit.unitNumber} has an expired or invalid expiry date.`,
          });
        }

        if (new Date(unit.collectionDate) > new Date()) {
          return res.status(400).json({
            success: false,
            message: `Blood unit ${unit.unitNumber} has a future collection date.`,
          });
        }

        if (new Date(unit.expiryDate) <= new Date(unit.collectionDate)) {
          return res.status(400).json({
            success: false,
            message: `Blood unit ${unit.unitNumber} has an invalid date range.`,
          });
        }

        if (
          unit.volume !== undefined &&
          unit.volume !== null &&
          (!Number.isFinite(Number(unit.volume)) || Number(unit.volume) <= 0)
        ) {
          return res.status(400).json({
            success: false,
            message: `Blood unit ${unit.unitNumber} has an invalid volume.`,
          });
        }
      }
    }

    let receptionId;

    await session.withTransaction(async () => {
      const supply = await BloodSupply.findById(id).session(session);

      if (!supply) {
        const error = new Error("Blood supply order not found.");
        error.statusCode = 404;
        throw error;
      }

      if (!["DISPATCHED", "PARTIALLY_RECEIVED"].includes(supply.status)) {
        const error = new Error(
          "Only dispatched or partially received supplies can be received."
        );
        error.statusCode = 409;
        throw error;
      }

      // Load previous receptions to prevent over-receiving.
      const previousReceptions = await BloodReception.find({
        bloodSupply: supply._id,
      })
        .session(session)
        .lean();

      const receptionItems = [];
      const unitDocuments = [];

      for (const item of items) {
        const supplyItem = supply.items.find(
          (entry) => entry._id.toString() === item.supplyItemId.toString()
        );

        if (!supplyItem) {
          const error = new Error(
            `Supply item ${item.supplyItemId} does not belong to this order.`
          );
          error.statusCode = 400;
          throw error;
        }

        const previousReceived = previousReceptions.reduce(
          (total, reception) => {
            const previousItem = reception.items.find(
              (entry) =>
                entry.supplyItemId.toString() ===
                item.supplyItemId.toString()
            );

            return total + (previousItem?.unitsReceived || 0);
          },
          0
        );

        const previousRejected = previousReceptions.reduce(
          (total, reception) => {
            const previousItem = reception.items.find(
              (entry) =>
                entry.supplyItemId.toString() ===
                item.supplyItemId.toString()
            );

            return total + (previousItem?.unitsRejected || 0);
          },
          0
        );

        const unitsRejected = item.unitsRejected ?? 0;

        const remaining =
          supplyItem.unitsDispatched -
          previousReceived -
          previousRejected;

        if (item.unitsReceived + unitsRejected > remaining) {
          const error = new Error(
            `Received and rejected quantities exceed the remaining dispatched quantity for ${supplyItem.bloodGroup} ${supplyItem.componentType}.`
          );
          error.statusCode = 409;
          throw error;
        }

        receptionItems.push({
          supplyItemId: supplyItem._id,
          bloodGroup: supplyItem.bloodGroup,
          componentType: supplyItem.componentType,
          unitsDispatched: supplyItem.unitsDispatched,
          unitsReceived: item.unitsReceived,
          unitsRejected,
        });

        for (const unit of item.units) {
          unitDocuments.push({
            unitNumber: unit.unitNumber.trim().toUpperCase(),
            bloodReception: null,
            bloodSupply: supply._id,
            externalBloodCentre: supply.externalBloodCentre,
            bloodGroup: supplyItem.bloodGroup,
            componentType: supplyItem.componentType,
            volume: unit.volume ?? null,
            volumeUnit: "ML",
            collectionDate: new Date(unit.collectionDate),
            expiryDate: new Date(unit.expiryDate),
            storageLocation: unit.storageLocation || "",
            storageTemperature: unit.storageTemperature ?? null,
            temperatureUnit: unit.temperatureUnit || "CELSIUS",
            labelVerified: unit.labelVerified === true,
            sourceDocumentsVerified:
              unit.sourceDocumentsVerified === true,
            screeningReportReference:
              unit.screeningReportReference || "",
            bloodUnitRemarks: unit.remarks || "",
            status: "QUARANTINED",
            verificationStatus: "PENDING",
            createdBy: req.user.userId,
          });
        }
      }

      const duplicateUnitNumbers = new Set();

      for (const unit of unitDocuments) {
        if (duplicateUnitNumbers.has(unit.unitNumber)) {
          const error = new Error(
            `Duplicate unit number in reception: ${unit.unitNumber}.`
          );
          error.statusCode = 400;
          throw error;
        }

        duplicateUnitNumbers.add(unit.unitNumber);
      }

      // Create the reception record first.
      const [reception] = await BloodReception.create(
        [
          {
            receptionId: generateReceptionId(),
            bloodSupply: supply._id,
            externalBloodCentre: supply.externalBloodCentre,
            receivedBy: req.user.userId,
            items: receptionItems,
            transportTemperature:
              transportTemperature === undefined ||
              transportTemperature === null
                ? null
                : Number(transportTemperature),
            temperatureUnit,
            temperatureCondition,
            sealCondition,
            documentsVerified,
            documentReference,
            remarks,
            status: "QUARANTINED",
          },
        ],
        { session }
      );

      receptionId = reception._id;

      // Link every unit to its reception.
      for (const unit of unitDocuments) {
        unit.bloodReception = reception._id;
      }

      if (unitDocuments.length > 0) {
        await BloodUnit.insertMany(unitDocuments, {
          session,
          ordered: true,
        });
      }

      // Update cumulative accepted quantities on the supply.
      for (const item of receptionItems) {
        const supplyItem = supply.items.find(
          (entry) =>
            entry._id.toString() === item.supplyItemId.toString()
        );

        supplyItem.unitsReceived += item.unitsReceived;
      }

      // Determine whether every dispatched unit has been accounted for.
      const updatedReceptions = [
        ...previousReceptions,
        {
          items: receptionItems,
        },
      ];

      const allItemsAccountedFor = supply.items.every((supplyItem) => {
        const accountedFor = updatedReceptions.reduce(
          (total, receptionEntry) => {
            const matchingItem = receptionEntry.items.find(
              (entry) =>
                entry.supplyItemId.toString() ===
                supplyItem._id.toString()
            );

            return (
              total +
              (matchingItem?.unitsReceived || 0) +
              (matchingItem?.unitsRejected || 0)
            );
          },
          0
        );

        return accountedFor >= supplyItem.unitsDispatched;
      });

      supply.status = allItemsAccountedFor
        ? "RECEIVED"
        : "PARTIALLY_RECEIVED";

      if (allItemsAccountedFor) {
        supply.deliveredAt = new Date();
      }

      supply.updatedBy = req.user.userId;

      await supply.save({ session });
    });

    const reception = await BloodReception.findById(receptionId)
      .populate("bloodSupply")
      .populate("externalBloodCentre")
      .populate("receivedBy", "name email");

    return res.status(201).json({
      success: true,
      message:
        "Blood supply reception recorded. All received units are quarantined pending verification.",
      data: reception,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  } finally {
    await session.endSession();
  }
};

module.exports = {
  generateReceptionId,
  receiveBloodSupply,
};
