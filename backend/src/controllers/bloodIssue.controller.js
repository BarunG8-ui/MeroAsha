const mongoose = require("mongoose");

const BloodIssue = require("../models/BloodIssue");
const BloodRequest = require("../models/BloodRequest");
const BloodInventory = require("../models/BloodInventory");
const {
  createBloodRecordId,
  validateIssueCreationStatus,
} = require("../utils/bloodBankWorkflow");
const parsePagination = require("../utils/pagination");

// ============================================================
// ISSUE BLOOD
// ============================================================

const issueBlood = async (req, res, next) => {
  const statusError = validateIssueCreationStatus(req.body?.status);

  if (statusError) {
    return res.status(400).json({
      success: false,
      message: statusError,
    });
  }

  const { bloodRequestId, unitsToIssue, remarks } = req.body;

  if (!bloodRequestId) {
    return res.status(400).json({
      success: false,
      message: "Blood request ID is required",
    });
  }

  const session = await mongoose.startSession();
  let issueId = null;

  try {
    await session.withTransaction(async () => {
      const bloodRequest = await BloodRequest.findById(
        bloodRequestId
      ).session(session);

      if (!bloodRequest) {
        const error = new Error("Blood request not found");
        error.statusCode = 404;
        throw error;
      }

      if (
        !["APPROVED", "PARTIALLY_FULFILLED"].includes(
          bloodRequest.status
        )
      ) {
        const error = new Error(
          "Blood request must be approved before blood can be issued"
        );
        error.statusCode = 400;
        throw error;
      }

      const previousIssues = await BloodIssue.find({
        bloodRequestId: bloodRequest._id,
        status: "ISSUED",
      }).session(session);

      const alreadyIssued = previousIssues.reduce(
        (total, issue) => total + issue.unitsIssued,
        0
      );

      const remainingUnits =
        bloodRequest.unitsRequired - alreadyIssued;

      if (remainingUnits <= 0) {
        const error = new Error(
          "This blood request has already been fulfilled"
        );
        error.statusCode = 400;
        throw error;
      }

      const requestedUnits =
        unitsToIssue === undefined
          ? remainingUnits
          : Number(unitsToIssue);

      if (
        !Number.isInteger(requestedUnits) ||
        requestedUnits <= 0
      ) {
        const error = new Error(
          "Units to issue must be a positive integer"
        );
        error.statusCode = 400;
        throw error;
      }

      if (requestedUnits > remainingUnits) {
        const error = new Error(
          `Only ${remainingUnits} unit(s) remain to be fulfilled`
        );
        error.statusCode = 400;
        throw error;
      }

      const inventory = await BloodInventory.find({
        bloodGroup: bloodRequest.bloodGroup,
        componentType: bloodRequest.componentType,
        active: true,
        expiryDate: { $gt: new Date() },
        unitsAvailable: { $gt: 0 },
        status: {
          $in: ["AVAILABLE", "LOW_STOCK"],
        },
      })
        .sort({ expiryDate: 1 })
        .session(session);

      if (!inventory.length) {
        const error = new Error(
          "No suitable blood inventory is currently available"
        );
        error.statusCode = 400;
        throw error;
      }

      let remainingToAllocate = requestedUnits;
      const allocations = [];

      for (const stock of inventory) {
        if (remainingToAllocate <= 0) {
          break;
        }

        const unitsFromThisStock = Math.min(
          stock.unitsAvailable,
          remainingToAllocate
        );

        stock.unitsAvailable -= unitsFromThisStock;

        if (stock.unitsAvailable === 0) {
          stock.status = "UNAVAILABLE";
          stock.active = false;
        } else if (
          stock.unitsAvailable <= stock.minimumRequiredUnits
        ) {
          stock.status = "LOW_STOCK";
        } else {
          stock.status = "AVAILABLE";
        }

        stock.lastUpdatedBy = req.user.userId;
        await stock.save({ session });

        allocations.push({
          inventoryId: stock._id,
          unitsIssued: unitsFromThisStock,
        });

        remainingToAllocate -= unitsFromThisStock;
      }

      if (remainingToAllocate > 0) {
        const error = new Error(
          "Insufficient blood inventory to fulfill this issue"
        );
        error.statusCode = 400;
        throw error;
      }

      const [bloodIssue] = await BloodIssue.create(
        [
          {
            issueId: createBloodRecordId("BIS"),
            bloodRequestId: bloodRequest._id,
            patientId: bloodRequest.patientId,
            bloodGroup: bloodRequest.bloodGroup,
            componentType: bloodRequest.componentType,
            unitsIssued: requestedUnits,
            allocations,
            issuedBy: req.user.userId,
            status: "ISSUED",
            issuedAt: new Date(),
            remarks: remarks || "",
          },
        ],
        { session }
      );

      const totalIssued = alreadyIssued + requestedUnits;

      bloodRequest.status =
        totalIssued >= bloodRequest.unitsRequired
          ? "FULFILLED"
          : "PARTIALLY_FULFILLED";

      if (bloodRequest.status === "FULFILLED") {
        bloodRequest.fulfilledAt = new Date();
      }

      await bloodRequest.save({ session });

      issueId = bloodIssue._id;
    });

    const populatedIssue = await BloodIssue.findById(issueId)
      .populate({
        path: "patientId",
        populate: {
          path: "userId",
          select: "name email",
        },
      })
      .populate("bloodRequestId")
      .populate("issuedBy", "name email role")
      .populate("allocations.inventoryId");

    return res.status(201).json({
      success: true,
      message: "Blood issued successfully",
      issue: populatedIssue,
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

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

// ============================================================
// GET BLOOD ISSUES
// ============================================================

const getBloodIssues = async (req, res, next) => {
  try {
    const {
      search = "",
      bloodGroup,
      componentType,
      status,
      bloodRequestId,
    } = req.query;

    const pagination = parsePagination(req.query, {
      optional: true,
    });

    if (pagination?.error) {
      return res.status(400).json({
        success: false,
        message: pagination.error,
      });
    }

    const filter = {};

    if (bloodRequestId) {
      if (!mongoose.Types.ObjectId.isValid(bloodRequestId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid blood request ID.",
        });
      }

      filter.bloodRequestId = bloodRequestId;
    }

    const allowedBloodGroups = [
      "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
    ];

    const allowedComponents = [
      "WHOLE_BLOOD",
      "RED_CELLS",
      "PLASMA",
      "PLATELETS",
      "CRYOPRECIPITATE",
    ];

    const allowedStatuses = ["ISSUED", "CANCELLED"];

    if (bloodGroup) {
      if (!allowedBloodGroups.includes(bloodGroup)) {
        return res.status(400).json({
          success: false,
          message: "Invalid blood group.",
        });
      }
      filter.bloodGroup = bloodGroup;
    }

    if (componentType) {
      if (!allowedComponents.includes(componentType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid component type.",
        });
      }
      filter.componentType = componentType;
    }

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid issue status.",
        });
      }
      filter.status = status;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.issueId = new RegExp(escaped, "i");
    }

    let query = BloodIssue.find(filter)
      .populate({
        path: "patientId",
        populate: {
          path: "userId",
          select: "name email",
        },
      })
      .populate("bloodRequestId")
      .populate("issuedBy", "name email role")
      .populate("allocations.inventoryId")
      .sort({ issuedAt: -1, _id: -1 });

    if (pagination) {
      query = query
        .skip(pagination.skip)
        .limit(pagination.limit);
    }

    const [issues, total] = await Promise.all([
      query,
      BloodIssue.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: issues.length,
      total,
      ...(pagination && {
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      }),
      issues,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET MY BLOOD ISSUES
// ============================================================

const getMyBloodIssues = async (req, res, next) => {
  try {
    const Patient = require("../models/Patient");

    const patient = await Patient.findOne({
      userId: req.user.userId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const {
      search = "",
      bloodGroup,
      componentType,
      status,
    } = req.query;

    const pagination = parsePagination(req.query, {
      optional: true,
    });

    if (pagination?.error) {
      return res.status(400).json({
        success: false,
        message: pagination.error,
      });
    }

    const filter = {
      patientId: patient._id,
    };

    const allowedBloodGroups = [
      "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
    ];

    const allowedComponents = [
      "WHOLE_BLOOD",
      "RED_CELLS",
      "PLASMA",
      "PLATELETS",
      "CRYOPRECIPITATE",
    ];

    const allowedStatuses = ["ISSUED", "CANCELLED"];

    if (bloodGroup) {
      if (!allowedBloodGroups.includes(bloodGroup)) {
        return res.status(400).json({
          success: false,
          message: "Invalid blood group.",
        });
      }
      filter.bloodGroup = bloodGroup;
    }

    if (componentType) {
      if (!allowedComponents.includes(componentType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid component type.",
        });
      }
      filter.componentType = componentType;
    }

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid issue status.",
        });
      }
      filter.status = status;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.issueId = new RegExp(escaped, "i");
    }

    let query = BloodIssue.find(filter)
      .populate("bloodRequestId")
      .populate("issuedBy", "name email role")
      .populate("allocations.inventoryId")
      .sort({ issuedAt: -1, _id: -1 });

    if (pagination) {
      query = query
        .skip(pagination.skip)
        .limit(pagination.limit);
    }

    const [issues, total] = await Promise.all([
      query,
      BloodIssue.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: issues.length,
      total,
      ...(pagination && {
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      }),
      issues,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET BLOOD ISSUE BY ID
// ============================================================

const getBloodIssueById = async (req, res, next) => {
  try {
    const issue = await BloodIssue.findById(req.params.id)
      .populate({
        path: "patientId",
        populate: {
          path: "userId",
          select: "name email",
        },
      })
      .populate("bloodRequestId")
      .populate("issuedBy", "name email role")
      .populate("allocations.inventoryId");

    if (!issue) {
      return res.status(404).json({
        success: false,
        message: "Blood issue not found",
      });
    }

    // Patient can only access their own issue
    if (req.user.role === "PATIENT") {
      const Patient = require("../models/Patient");

      const patient = await Patient.findOne({
        userId: req.user.userId,
      });

      if (
        !patient ||
        issue.patientId._id.toString() !==
          patient._id.toString()
      ) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this blood issue",
        });
      }
    }

    res.status(200).json({
      success: true,
      issue,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  issueBlood,
  getBloodIssues,
  getMyBloodIssues,
  getBloodIssueById,
};
