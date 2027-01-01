
const mongoose = require("mongoose");

const BloodSupply = require("../models/BloodSupply");
const ExternalBloodCentre = require("../models/ExternalBloodCentre");

// =========================================
// GENERATE UNIQUE SUPPLY ID
// =========================================

const generateSupplyId = () => {
  const uniquePart = new mongoose.Types.ObjectId()
    .toString()
    .slice(-10)
    .toUpperCase();

  return `SUP-${uniquePart}`;
};

// =========================================
// CREATE BLOOD SUPPLY ORDER
// =========================================

const createBloodSupply = async (req, res, next) => {
  try {
    const {
      externalBloodCentre,
      supplierReference,
      items,
      expectedDeliveryDate,
      deliveryRemarks,
    } = req.body;

    if (
      !externalBloodCentre ||
      !Array.isArray(items) ||
      items.length === 0 ||
      !expectedDeliveryDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Blood centre, supply items and expected delivery date are required.",
      });
    }

    const deliveryDate = new Date(expectedDeliveryDate);

    if (
      Number.isNaN(deliveryDate.getTime()) ||
      deliveryDate <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Expected delivery date must be a valid future date.",
      });
    }

    const centre = await ExternalBloodCentre.findById(
      externalBloodCentre
    );

    if (!centre) {
      return res.status(404).json({
        success: false,
        message: "External blood centre not found.",
      });
    }

    if (
      !centre.active ||
      centre.verificationStatus !== "VERIFIED" ||
      centre.licenseValidUntil <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Only active, verified centres with valid licenses can supply blood.",
      });
    }

    const supply = await BloodSupply.create({
      supplyId: generateSupplyId(),
      externalBloodCentre,
      supplierReference: supplierReference || "",
      items,
      expectedDeliveryDate: deliveryDate,
      deliveryRemarks: deliveryRemarks || "",
      status: "ORDERED",
      createdBy: req.user.userId,
    });

    const populatedSupply = await BloodSupply.findById(supply._id)
      .populate("externalBloodCentre", "centreName registrationNumber licenseNumber")
      .populate("createdBy", "name email");

    return res.status(201).json({
      success: true,
      message: "Blood supply order created successfully.",
      data: populatedSupply,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// GET ALL BLOOD SUPPLY ORDERS
// =========================================

const getBloodSupplies = async (req, res, next) => {
  try {
    const {
      search,
      status,
      externalBloodCentre,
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

    if (status) {
      const allowedStatuses = [
        "DRAFT",
        "ORDERED",
        "DISPATCHED",
        "PARTIALLY_RECEIVED",
        "RECEIVED",
        "CANCELLED",
      ];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid supply status.",
        });
      }

      filter.status = status;
    }

    if (externalBloodCentre) {
      if (!mongoose.isValidObjectId(externalBloodCentre)) {
        return res.status(400).json({
          success: false,
          message: "Invalid external blood centre ID.",
        });
      }

      filter.externalBloodCentre = externalBloodCentre;
    }

    if (search?.trim()) {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.supplierReference = {
        $regex: escapedSearch,
        $options: "i",
      };
    }

    const skip = (pageNumber - 1) * limitNumber;

    const [supplies, total] = await Promise.all([
      BloodSupply.find(filter)
        .populate("externalBloodCentre", "centreName registrationNumber")
        .populate("createdBy", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      BloodSupply.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: supplies,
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
// GET BLOOD SUPPLY BY ID
// =========================================

const getBloodSupplyById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood supply ID.",
      });
    }

    const supply = await BloodSupply.findById(req.params.id)
      .populate("externalBloodCentre")
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email");

    if (!supply) {
      return res.status(404).json({
        success: false,
        message: "Blood supply order not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: supply,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// CANCEL BLOOD SUPPLY ORDER
// =========================================

const cancelBloodSupply = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood supply ID.",
      });
    }

    const supply = await BloodSupply.findById(req.params.id);

    if (!supply) {
      return res.status(404).json({
        success: false,
        message: "Blood supply order not found.",
      });
    }

    if (!["DRAFT", "ORDERED"].includes(supply.status)) {
      return res.status(409).json({
        success: false,
        message: "Only draft or ordered supplies can be cancelled.",
      });
    }

    supply.status = "CANCELLED";
    supply.updatedBy = req.user.userId;

    await supply.save();

    return res.status(200).json({
      success: true,
      message: "Blood supply order cancelled successfully.",
      data: supply,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================
// MARK BLOOD SUPPLY AS DISPATCHED
// =========================================

const dispatchBloodSupply = async (req, res, next) => {
  try {
    const { transportReference, deliveryRemarks } = req.body;

    if (!transportReference?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Transport reference is required.",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood supply ID.",
      });
    }

    const supply = await BloodSupply.findById(req.params.id);

    if (!supply) {
      return res.status(404).json({
        success: false,
        message: "Blood supply order not found.",
      });
    }

    if (supply.status !== "ORDERED") {
      return res.status(409).json({
        success: false,
        message: "Only ordered supplies can be dispatched.",
      });
    }

    const dispatchedUnits = supply.items.reduce(
      (total, item) => total + item.unitsOrdered,
      0
    );

    if (dispatchedUnits <= 0) {
      return res.status(400).json({
        success: false,
        message: "Supply order contains no dispatchable units.",
      });
    }

    supply.items.forEach((item) => {
      item.unitsDispatched = item.unitsOrdered;
    });

    supply.status = "DISPATCHED";
    supply.dispatchedAt = new Date();
    supply.transportReference = transportReference.trim();
    supply.deliveryRemarks = deliveryRemarks || "";
    supply.updatedBy = req.user.userId;

    await supply.save();

    return res.status(200).json({
      success: true,
      message: "Blood supply marked as dispatched.",
      data: supply,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  generateSupplyId,
  createBloodSupply,
  getBloodSupplies,
  getBloodSupplyById,
  cancelBloodSupply,
  dispatchBloodSupply,
};
