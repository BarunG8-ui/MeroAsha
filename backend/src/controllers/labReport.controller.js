
const mongoose = require("mongoose");

const LabRequest = require("../models/LabRequest");
const LabReport = require("../models/LabReport");
const LabTest = require("../models/LabTest");
const Patient = require("../models/Patient");

const emitReportsUpdated = require("../utils/reportEvents");

// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------

const isValidId = (id) => mongoose.isValidObjectId(id);

const canEditReport = (report) =>
  report.reportStatus === "DRAFT";

const reportFields = [
  "result",
  "unit",
  "referenceRange",
  "interpretation",
  "remarks",
  "parameters",
];

const validateReportBody = (body) => {
  for (const field of reportFields) {
    if (field === "parameters") continue;

    if (
      body[field] !== undefined &&
      typeof body[field] !== "string"
    ) {
      return `${field} must be a string.`;
    }
  }

  if (body.parameters !== undefined) {
    if (!Array.isArray(body.parameters)) {
      return "parameters must be an array.";
    }

    for (const parameter of body.parameters) {
      if (
        !parameter ||
        typeof parameter !== "object" ||
        typeof parameter.key !== "string" ||
        typeof parameter.value !== "string"
      ) {
        return "Each parameter must contain a key and a string value.";
      }
    }
  }

  return null;
};

const buildReportParameters = (definitions = [], submitted = []) => {
  const values = new Map(
    submitted.map((item) => [item.key, item.value])
  );

  return definitions.map((definition) => {
    const value = values.get(definition.key) || "";
    const numericValue = Number(value);
    const hasNumericValue = value.trim() !== "" && Number.isFinite(numericValue);

    let flag = "UNCLASSIFIED";

    if (hasNumericValue) {
      const min = definition.normalMin;
      const max = definition.normalMax;

      if (min !== null && min !== undefined && numericValue < min) {
        flag = "LOW";
      } else if (max !== null && max !== undefined && numericValue > max) {
        flag = "HIGH";
      } else if (
        (min !== null && min !== undefined) ||
        (max !== null && max !== undefined)
      ) {
        flag = "NORMAL";
      }
    }

    return {
      key: definition.key,
      name: definition.name,
      value,
      unit: definition.unit || "",
      referenceRange: definition.referenceRange || "",
      normalMin: definition.normalMin ?? null,
      normalMax: definition.normalMax ?? null,
      required: definition.required !== false,
      flag,
    };
  });
};

const getAuthenticatedUserId = (req) =>
  req.user?.userId || req.user?._id;

// ------------------------------------------------------------
// 1. CREATE A DRAFT LAB REPORT
// POST /api/lab-reports
// ------------------------------------------------------------

exports.createLabReport = async (req, res) => {
  try {
    const { labRequestId, testId } = req.body;

    if (
      !labRequestId ||
      !testId ||
      !isValidId(labRequestId) ||
      !isValidId(testId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid lab request and test IDs are required.",
      });
    }

    const validationError = validateReportBody(req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const labRequest = await LabRequest.findById(labRequestId);

    if (!labRequest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory request not found.",
      });
    }

    if (
      ["COMPLETED", "CANCELLED"].includes(labRequest.status)
    ) {
      return res.status(409).json({
        success: false,
        message: "Cannot create a report for a closed request.",
      });
    }

    // Reports can only be created after sample collection begins.
    if (!["SAMPLE_COLLECTION", "PROCESSING"].includes(labRequest.status)) {
      return res.status(409).json({
        success: false,
        message: "Start sample collection before creating a laboratory report.",
      });
    }

    if (!Array.isArray(labRequest.tests)) {
      return res.status(409).json({
        success: false,
        message: "The laboratory request has no valid test list.",
      });
    }

    const requestedTest = labRequest.tests.find(
      (test) => String(test.testId) === String(testId)
    );

    if (!requestedTest) {
      return res.status(400).json({
        success: false,
        message: "This test does not belong to the request.",
      });
    }

    const test = await LabTest.findById(testId);

    if (!test) {
      return res.status(404).json({
        success: false,
        message: "Laboratory test not found.",
      });
    }

    const existingReport = await LabReport.findOne({
      labRequestId,
      testId,
    });

    if (existingReport) {
      return res.status(409).json({
        success: false,
        message: "A report already exists for this requested test.",
      });
    }

    const userId = getAuthenticatedUserId(req);

    const reportId =
      "RPT-" +
      Date.now().toString() +
      "-" +
      Math.random().toString(36).slice(2, 7).toUpperCase();

    const report = await LabReport.create({
      reportId,
      labRequestId,
      patientId: labRequest.patientId,
      testId,
      result: req.body.result || "",
      unit: req.body.unit || "",
      referenceRange: req.body.referenceRange || "",
      interpretation: req.body.interpretation || "",
      remarks: req.body.remarks || "",
      parameters: buildReportParameters(
        test.parameters || [],
        req.body.parameters || []
      ),
      reportStatus: "DRAFT",
      performedBy: userId,
      verifiedBy: null,
      reportedAt: null,
    });

    if (labRequest.status === "SAMPLE_COLLECTION") {
      labRequest.status = "PROCESSING";
    }

    requestedTest.status = "PROCESSING";

    await labRequest.save();

    // Real-time Hospital Reports update.
    emitReportsUpdated(req, "LabReport", "created");

    return res.status(201).json({
      success: true,
      message: "Draft laboratory report created successfully.",
      data: report,
    });
  } catch (error) {
    console.error("Create lab report:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A report already exists for this requested test.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create laboratory report.",
    });
  }
};

// ------------------------------------------------------------
// 2. UPDATE A DRAFT REPORT
// PATCH /api/lab-reports/:id
// ------------------------------------------------------------

exports.updateDraftLabReport = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory report ID.",
      });
    }

    const report = await LabReport.findById(id);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Laboratory report not found.",
      });
    }

    if (!canEditReport(report)) {
      return res.status(409).json({
        success: false,
        message: "Finalized reports cannot be edited.",
      });
    }

    const validationError = validateReportBody(req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const updates = {};

    for (const field of reportFields) {
      if (field !== "parameters" && req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (req.body.parameters !== undefined) {
      const existing = new Map(
        (report.parameters || []).map((item) => [item.key, item])
      );

      const unknownParameter = req.body.parameters.find(
        (submitted) => !existing.has(submitted.key)
      );

      if (unknownParameter) {
        return res.status(400).json({
          success: false,
          message: `Unknown report parameter: ${unknownParameter.key}`,
        });
      }

      updates.parameters = req.body.parameters.map((submitted) => {
        const definition = existing.get(submitted.key);
        const value = String(submitted.value ?? "").trim();
        const numericValue = Number(value);
        const hasNumericValue =
          value !== "" && Number.isFinite(numericValue);

        let flag = "UNCLASSIFIED";

        if (hasNumericValue) {
          if (
            definition.normalMin !== null &&
            definition.normalMin !== undefined &&
            numericValue < definition.normalMin
          ) {
            flag = "LOW";
          } else if (
            definition.normalMax !== null &&
            definition.normalMax !== undefined &&
            numericValue > definition.normalMax
          ) {
            flag = "HIGH";
          } else if (
            definition.normalMin !== null ||
            definition.normalMax !== null
          ) {
            flag = "NORMAL";
          }
        }

        return {
          ...definition.toObject(),
          value,
          flag,
        };
      });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one report field to update.",
      });
    }

    Object.assign(report, updates);
    await report.save();

    emitReportsUpdated(req, "LabReport", "updated");

    return res.status(200).json({
      success: true,
      message: "Draft report updated successfully.",
      data: report,
    });
  } catch (error) {
    console.error("Update lab report:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update laboratory report.",
    });
  }
};

// 3. GET REPORTS FOR AUTHORIZED STAFF
// GET /api/lab-reports
// ------------------------------------------------------------

exports.getLabReports = async (req, res) => {
  try {
    const { reportStatus, patientId } = req.query;

    const filter = {};

    // Doctors may see only reports belonging to requests they created.
    if (req.user?.role === "DOCTOR") {
      const doctorId = req.user?.doctorId;

      if (!doctorId || !isValidId(doctorId)) {
        return res.status(403).json({
          success: false,
          message: "A valid doctor profile is required.",
        });
      }

      const doctorRequests = await LabRequest.find({ doctorId })
        .select("_id")
        .lean();

      filter.labRequestId = {
        $in: doctorRequests.map((request) => request._id),
      };
    }

    if (reportStatus) {
      if (!["DRAFT", "FINAL"].includes(reportStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid report status.",
        });
      }

      filter.reportStatus = reportStatus;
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

    const reports = await LabReport.find(filter)
      .populate({
        path: "patientId",
        populate: {
          path: "userId",
          select: "name email phone",
        },
      })
      .populate("testId")
      .populate("labRequestId")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: reports.length,
      data: reports,
    });
  } catch (error) {
    console.error("Get lab reports:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory reports.",
    });
  }
};

// ------------------------------------------------------------
// 4. GET THE LOGGED-IN PATIENT'S FINAL REPORTS
// GET /api/lab-reports/my
// ------------------------------------------------------------

exports.getMyLabReports = async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);

    if (!userId || !isValidId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication is required.",
      });
    }

    // Find the patient's database profile from the user account.
    const patient = await Patient.findOne({ userId });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    // LabReport.patientId must reference Patient._id.
    const reports = await LabReport.find({
      patientId: patient._id,
      reportStatus: "FINAL",
    })
      .populate("testId")
      .populate("labRequestId")
      .sort({ reportedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: reports.length,
      data: reports,
    });
  } catch (error) {
    console.error("Get patient reports:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve patient reports.",
    });
  }
};

// ------------------------------------------------------------
// 5. FINALIZE A REPORT
// PATCH /api/lab-reports/:id/finalize
// ------------------------------------------------------------

exports.finalizeLabReport = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory report ID.",
      });
    }

    const report = await LabReport.findById(id);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Laboratory report not found.",
      });
    }

    if (report.reportStatus === "FINAL") {
      return res.status(409).json({
        success: false,
        message: "This report has already been finalized.",
      });
    }

    if (Array.isArray(report.parameters) && report.parameters.length > 0) {
      const missing = report.parameters
        .filter((parameter) =>
          parameter.required !== false &&
          !String(parameter.value || "").trim()
        )
        .map((parameter) => parameter.name);

      if (missing.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Enter all required measurements: ${missing.join(", ")}.`,
        });
      }
    } else if (!String(report.result || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Enter the test result before finalizing.",
      });
    }

    const labRequest = await LabRequest.findById(
      report.labRequestId
    );

    if (!labRequest) {
      return res.status(404).json({
        success: false,
        message: "Associated laboratory request not found.",
      });
    }

    if (
      ["COMPLETED", "CANCELLED"].includes(labRequest.status)
    ) {
      return res.status(409).json({
        success: false,
        message: "The associated request is already closed.",
      });
    }

    if (!Array.isArray(labRequest.tests)) {
      return res.status(409).json({
        success: false,
        message: "The laboratory request has no valid test list.",
      });
    }

    const requestedTest = labRequest.tests.find(
      (test) => String(test.testId) === String(report.testId)
    );

    if (!requestedTest) {
      return res.status(409).json({
        success: false,
        message: "The report test no longer matches the request.",
      });
    }

    const userId = getAuthenticatedUserId(req);

    report.reportStatus = "FINAL";
    report.verifiedBy = userId;
    report.reportedAt = new Date();

    requestedTest.status = "COMPLETED";

    const allTestsCompleted = labRequest.tests.every(
      (test) => test.status === "COMPLETED"
    );

    if (allTestsCompleted) {
      labRequest.status = "COMPLETED";
      labRequest.completedAt = new Date();
    } else {
      labRequest.status = "PROCESSING";
    }

    // Save the request first, then the finalized report.
    await labRequest.save();
    await report.save();

    // Real-time Hospital Reports update after both writes succeed.
    emitReportsUpdated(req, "LabReport", "finalized");

    return res.status(200).json({
      success: true,
      message: "Laboratory report finalized successfully.",
      data: report,
    });
  } catch (error) {
    console.error("Finalize lab report:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to finalize laboratory report.",
    });
  }
};
