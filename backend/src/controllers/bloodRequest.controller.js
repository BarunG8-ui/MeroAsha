
const BloodRequest = require("../models/BloodRequest");
const BloodIssue = require("../models/BloodIssue");
const emitReportsUpdated = require("../utils/reportEvents");
const parsePagination = require("../utils/pagination");
const {
  createWithUniqueBloodRecordId,
  validateRequestStatusTransition,
} = require("../utils/bloodBankWorkflow");

// ============================================================
// CREATE BLOOD REQUEST
// ============================================================

const createBloodRequest = async (req, res, next) => {
  try {
    const body = req.body || {};
    const {
      patientId: requestedPatientId,
      bloodGroup,
      componentType,
      unitsRequired,
      urgency,
      reason,
      requiredBy,
      remarks,
    } = body;

    if (
      !bloodGroup ||
      !componentType ||
      !unitsRequired ||
      !reason
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Blood group, component type, units required and reason are required",
      });
    }

    const patientId = req.user.patientId;

    if (!patientId) {
      return res.status(403).json({
        success: false,
        message: "An active patient profile is required to create a blood request",
      });
    }

    if (
      requestedPatientId &&
      String(requestedPatientId) !== String(patientId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only create blood requests for your own patient profile",
      });
    }

    const request = await createWithUniqueBloodRecordId(
      BloodRequest,
      "requestId",
      "BRQ",
      {
        patientId,
        requestedBy: req.user.userId,
        bloodGroup,
        componentType,
        unitsRequired,
        urgency: urgency || "NORMAL",
        reason,
        requiredBy: requiredBy || null,
        status: "REQUESTED",
        remarks: remarks || "",
      }
    );

    // Notify admin reports dashboard
    emitReportsUpdated(req, "BloodRequest", "created");

    const populatedRequest = await BloodRequest.findById(request._id)
      .populate("patientId", "patientId userId dateOfBirth gender bloodGroup")
      .populate("requestedBy", "name email role");

    res.status(201).json({
      success: true,
      message: "Blood request created successfully",
      request: populatedRequest,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET ALL BLOOD REQUESTS
// ============================================================

const getBloodRequests = async (req, res, next) => {
  try {
    const {
      search = "",
      bloodGroup,
      componentType,
      urgency,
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

    const filter = {};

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

    const allowedUrgencies = ["NORMAL", "URGENT", "EMERGENCY"];

    const allowedStatuses = [
      "REQUESTED",
      "APPROVED",
      "PARTIALLY_FULFILLED",
      "FULFILLED",
      "REJECTED",
      "CANCELLED",
    ];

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

    if (urgency) {
      if (!allowedUrgencies.includes(urgency)) {
        return res.status(400).json({
          success: false,
          message: "Invalid urgency.",
        });
      }
      filter.urgency = urgency;
    }

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid request status.",
        });
      }
      filter.status = status;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escaped, "i");

      filter.$or = [
        { requestId: searchRegex },
        { reason: searchRegex },
      ];
    }

    let query = BloodRequest.find(filter)
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate("requestedBy", "name email role")
      .populate("approvedBy", "name email role")
      .sort({
        urgency: -1,
        createdAt: -1,
        _id: -1,
      });

    if (pagination) {
      query = query
        .skip(pagination.skip)
        .limit(pagination.limit);
    }

    const [requests, total] = await Promise.all([
      query,
      BloodRequest.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: requests.length,
      total,
      ...(pagination && {
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      }),
      requests,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET MY BLOOD REQUESTS
// ============================================================

const getMyBloodRequests = async (req, res, next) => {
  try {
    if (!req.user.patientId) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const {
      search = "",
      bloodGroup,
      componentType,
      urgency,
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
      patientId: req.user.patientId,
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

    const allowedUrgencies = ["NORMAL", "URGENT", "EMERGENCY"];

    const allowedStatuses = [
      "REQUESTED",
      "APPROVED",
      "PARTIALLY_FULFILLED",
      "FULFILLED",
      "REJECTED",
      "CANCELLED",
    ];

    if (bloodGroup && !allowedBloodGroups.includes(bloodGroup)) {
      return res.status(400).json({
        success: false,
        message: "Invalid blood group filter",
      });
    }

    if (componentType && !allowedComponents.includes(componentType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid component type filter",
      });
    }

    if (urgency && !allowedUrgencies.includes(urgency)) {
      return res.status(400).json({
        success: false,
        message: "Invalid urgency filter",
      });
    }

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status filter",
      });
    }

    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (componentType) filter.componentType = componentType;
    if (urgency) filter.urgency = urgency;
    if (status) filter.status = status;

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escaped, "i");

      filter.$or = [
        { requestId: searchRegex },
        { reason: searchRegex },
      ];
    }

    let query = BloodRequest.find(filter)
      .populate("requestedBy", "name email role")
      .populate("approvedBy", "name email role")
      .sort({ createdAt: -1, _id: -1 });

    if (pagination) {
      query = query
        .skip(pagination.skip)
        .limit(pagination.limit);
    }

    const [requests, total] = await Promise.all([
      query,
      BloodRequest.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: requests.length,
      total,
      ...(pagination && {
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      }),
      requests,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET BLOOD REQUEST BY ID
// ============================================================

const getBloodRequestById = async (req, res, next) => {
  try {
    const request = await BloodRequest.findById(req.params.id);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found",
      });
    }

    if (
      req.user.role === "PATIENT" &&
      String(request.patientId) !== String(req.user.patientId)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this blood request",
      });
    }

    await request.populate([
      {
        path: "patientId",
        select: "patientId userId dateOfBirth gender bloodGroup",
      },
      { path: "requestedBy", select: "name email role" },
      { path: "approvedBy", select: "name email role" },
    ]);

    res.status(200).json({
      success: true,
      request,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// UPDATE BLOOD REQUEST STATUS
// ============================================================

const updateBloodRequestStatus = async (req, res, next) => {
  try {
    const {
      status,
      remarks,
    } = req.body;

    const request = await BloodRequest.findById(req.params.id);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Blood request not found",
      });
    }

    const issues = await BloodIssue.find({
      bloodRequestId: request._id,
      status: "ISSUED",
    }).select("unitsIssued");
    const issuedUnits = issues.reduce(
      (total, issue) => total + Number(issue.unitsIssued || 0),
      0
    );
    const transitionError = validateRequestStatusTransition(
      request.status,
      status,
      issuedUnits,
      Number(request.unitsRequired)
    );

    if (transitionError) {
      return res.status(400).json({
        success: false,
        message: transitionError,
      });
    }

    request.status = status;

    if (remarks !== undefined) {
      request.remarks = remarks;
    }

    if (status === "APPROVED") {
      request.approvedBy = req.user.userId;
      request.approvedAt = new Date();
    }

    if (status === "FULFILLED") {
      request.fulfilledAt = new Date();
    }

    await request.save();

    // Notify admin reports dashboard
    emitReportsUpdated(req, "BloodRequest", "status_updated");

    const updatedRequest = await BloodRequest.findById(request._id)
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate("requestedBy", "name email role")
      .populate("approvedBy", "name email role");

    res.status(200).json({
      success: true,
      message: "Blood request status updated successfully",
      request: updatedRequest,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBloodRequest,
  getBloodRequests,
  getMyBloodRequests,
  getBloodRequestById,
  updateBloodRequestStatus,
};
