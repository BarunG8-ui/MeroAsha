
const mongoose = require("mongoose");

const LabRequest = require("../models/LabRequest");
const LabTest = require("../models/LabTest");
const emitReportsUpdated = require("../utils/reportEvents");

const VALID_PRIORITIES = ["NORMAL", "URGENT", "STAT"];

const VALID_STATUSES = [
  "REQUESTED",
  "SAMPLE_COLLECTION",
  "PROCESSING",
  "COMPLETED",
  "CANCELLED",
];

const isValidId = (id) => mongoose.isValidObjectId(id);

const getErrorMessage = (error) =>
  error.name === "ValidationError"
    ? error.message
    : "An unexpected error occurred.";

// 1. CREATE A LAB REQUEST
exports.createLabRequest = async (req, res) => {
  try {
    const patientId = req.body.patientId;
    const doctorId = req.user?.doctorId;
    const departmentId = req.user?.departmentId;

    const {
      tests,
      appointmentId,
      clinicalNotes = "",
      priority = "NORMAL",
    } = req.body;

    if (!doctorId || !isValidId(doctorId)) {
      return res.status(403).json({
        success: false,
        message: "A valid doctor profile is required.",
      });
    }

    if (!departmentId || !isValidId(departmentId)) {
      return res.status(403).json({
        success: false,
        message: "A valid doctor department is required.",
      });
    }

    if (!patientId || !isValidId(patientId)) {
      return res.status(400).json({
        success: false,
        message: "A valid patient ID is required.",
      });
    }

    if (!Array.isArray(tests) || tests.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Select at least one laboratory test.",
      });
    }

    if (!VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request priority.",
      });
    }

    if (
      typeof clinicalNotes !== "string" ||
      clinicalNotes.length > 5000
    ) {
      return res.status(400).json({
        success: false,
        message: "Clinical notes must be text of at most 5000 characters.",
      });
    }

    if (appointmentId && !isValidId(appointmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID.",
      });
    }

    const normalizedTests = [];
    const seenTestIds = new Set();

    for (const item of tests) {
      if (!item?.testId || !isValidId(item.testId)) {
        return res.status(400).json({
          success: false,
          message: "Every requested test must have a valid test ID.",
        });
      }

      const testId = String(item.testId);

      if (seenTestIds.has(testId)) {
        return res.status(400).json({
          success: false,
          message: "Duplicate tests are not allowed in one request.",
        });
      }

      if (
        item.instructions !== undefined &&
        typeof item.instructions !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: "Test instructions must be text.",
        });
      }

      seenTestIds.add(testId);

      normalizedTests.push({
        testId,
        instructions: item.instructions || "",
        status: "REQUESTED",
      });
    }

    const activeTests = await LabTest.find({
      _id: {
        $in: normalizedTests.map((test) => test.testId),
      },
      active: true,
    }).select("_id");

    if (activeTests.length !== normalizedTests.length) {
      return res.status(400).json({
        success: false,
        message: "One or more tests do not exist or are inactive.",
      });
    }

    const requestId =
      "LAB-" +
      Date.now().toString() +
      "-" +
      Math.random().toString(36).slice(2, 7).toUpperCase();

    const labRequest = await LabRequest.create({
      requestId,
      patientId,
      doctorId,
      departmentId,
      appointmentId: appointmentId || null,
      tests: normalizedTests,
      clinicalNotes: clinicalNotes.trim(),
      priority,
      status: "REQUESTED",
      requestedAt: new Date(),
    });

    emitReportsUpdated(req, "LabRequest", "created");

    return res.status(201).json({
      success: true,
      message: "Laboratory request created successfully.",
      data: labRequest,
    });
  } catch (error) {
    console.error("Create lab request:", error);

    return res.status(
      error.name === "ValidationError" ? 400 : 500
    ).json({
      success: false,
      message: getErrorMessage(error),
    });
  }
};

// 2. GET LAB REQUESTS
exports.getLabRequests = async (req, res) => {
  try {
    const {
      status,
      priority,
      patientId,
      page = "1",
      limit = "20",
    } = req.query;

    const pageNumber = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters.",
      });
    }

    const filter = {};

    // Doctors can only view their own requests.
    if (req.user?.role === "DOCTOR") {
      if (!req.user.doctorId || !isValidId(req.user.doctorId)) {
        return res.status(403).json({
          success: false,
          message: "A valid doctor profile is required.",
        });
      }

      filter.doctorId = req.user.doctorId;
    }

    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid request status.",
        });
      }

      filter.status = status;
    }

    if (priority) {
      if (!VALID_PRIORITIES.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid priority.",
        });
      }

      filter.priority = priority;
    }

    if (patientId) {
      if (!isValidId(patientId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid patient ID.",
        });
      }

      filter.patientId = patientId;
    }

    const [requests, total] = await Promise.all([
      LabRequest.find(filter)
        .populate({
          path: "patientId",
          populate: {
            path: "userId",
            select: "name email phone",
          },
        })
        .populate({
          path: "doctorId",
          populate: {
            path: "userId",
            select: "name email phone",
          },
        })
        .populate("departmentId")
        .populate("tests.testId")
        .sort({ requestedAt: -1 })
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize)
        .lean(),

      LabRequest.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: requests.length,
      total,
      page: pageNumber,
      pages: Math.ceil(total / pageSize),
      data: requests,
    });
  } catch (error) {
    console.error("Get lab requests:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory requests.",
    });
  }
};

// 3. GET A SINGLE LAB REQUEST
exports.getLabRequestById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory request ID.",
      });
    }

    const filter = { _id: id };

    // Doctors can only view their own requests.
    if (req.user?.role === "DOCTOR") {
      if (!req.user.doctorId || !isValidId(req.user.doctorId)) {
        return res.status(403).json({
          success: false,
          message: "A valid doctor profile is required.",
        });
      }

      filter.doctorId = req.user.doctorId;
    }

    const labRequest = await LabRequest.findOne(filter)
      .populate({
          path: "patientId",
          populate: {
            path: "userId",
            select: "name email phone",
          },
        })
      .populate({
          path: "doctorId",
          populate: {
            path: "userId",
            select: "name email phone",
          },
        })
      .populate("departmentId")
      .populate("tests.testId");

    if (!labRequest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory request not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: labRequest,
    });
  } catch (error) {
    console.error("Get lab request:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory request.",
    });
  }
};

// 4. GET THE LOGGED-IN PATIENT'S REQUESTS
exports.getMyLabRequests = async (req, res) => {
  try {
    const patientId = req.user?.patientId;

    if (!patientId || !isValidId(patientId)) {
      return res.status(403).json({
        success: false,
        message: "A valid patient profile is required.",
      });
    }

    const requests = await LabRequest.find({ patientId })
      .populate({
          path: "doctorId",
          populate: {
            path: "userId",
            select: "name email phone",
          },
        })
      .populate("departmentId")
      .populate("tests.testId")
      .sort({ requestedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error) {
    console.error("Get my lab requests:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your laboratory requests.",
    });
  }
};

// 5. UPDATE THE REQUEST STATUS
exports.updateLabRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const role = req.user?.role;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory request ID.",
      });
    }

    const labRequest = await LabRequest.findById(id);

    if (!labRequest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory request not found.",
      });
    }

    const allowedTransitions = {
      LAB_ASSISTANT: {
        REQUESTED: ["SAMPLE_COLLECTION"],
      },
      LAB_TECHNICIAN: {
        SAMPLE_COLLECTION: ["PROCESSING"],
      },
      LAB_STAFF: {
        REQUESTED: ["SAMPLE_COLLECTION", "CANCELLED"],
        SAMPLE_COLLECTION: ["PROCESSING", "CANCELLED"],
        PROCESSING: ["CANCELLED"],
      },
      ADMIN: {
        REQUESTED: ["CANCELLED"],
        SAMPLE_COLLECTION: ["CANCELLED"],
        PROCESSING: ["CANCELLED"],
      },
    };

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory request status.",
      });
    }

    const roleTransitions = allowedTransitions[role] || {};
    const allowedStatuses = roleTransitions[labRequest.status] || [];

    if (!allowedStatuses.includes(status)) {
      return res.status(403).json({
        success: false,
        message: `Role ${role} cannot change status from ${labRequest.status} to ${status}.`,
      });
    }

    labRequest.status = status;

    if (status === "CANCELLED") {
      labRequest.tests.forEach((test) => {
        if (!["COMPLETED", "CANCELLED"].includes(test.status)) {
          test.status = "CANCELLED";
        }
      });
    }

    await labRequest.save();

    emitReportsUpdated(req, "LabRequest", "status_updated");

    return res.status(200).json({
      success: true,
      message: "Laboratory request status updated successfully.",
      data: labRequest,
    });
  } catch (error) {
    console.error("Update lab request status:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update laboratory request status.",
    });
  }
};
