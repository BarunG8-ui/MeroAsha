
const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Appointment = require("../models/Appointment");
const LabRequest = require("../models/LabRequest");
const LabReport = require("../models/LabReport");
const Prescription = require("../models/Prescription");
const PregnancyProfile = require("../models/PregnancyProfile");
const BloodRequest = require("../models/BloodRequest");
const PharmacyTransaction = require("../models/PharmacyTransaction");
const MedicineStock = require("../models/MedicineStock");

const REPORT_TIMEZONE = "Asia/Kolkata";

// Convert a calendar date in the hospital timezone into a UTC Date.
const localDateToUTC = (dateString) => {
  const [year, month, day] = dateString.split("-").map(Number);

  const targetUTC = Date.UTC(year, month - 1, day);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: REPORT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(targetUTC));

  const values = {};

  parts.forEach((part) => {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  });

  const representedUTC = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  const timezoneOffset = representedUTC - targetUTC;

  return new Date(targetUTC - timezoneOffset);
};

// Validate YYYY-MM-DD and reject invalid calendar dates.
const isValidDateString = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

// Build an inclusive calendar-date range using an exclusive end boundary.
const buildDateRange = (from, to) => {
  if (!from && !to) {
    return null;
  }

  if (from && !isValidDateString(from)) {
    throw new Error("Invalid 'from' date. Use YYYY-MM-DD.");
  }

  if (to && !isValidDateString(to)) {
    throw new Error("Invalid 'to' date. Use YYYY-MM-DD.");
  }

  if (from && to && from > to) {
    throw new Error("'from' date cannot be after 'to' date.");
  }

  let startDate = null;
  let endDate = null;

  if (from) {
    startDate = localDateToUTC(from);
  }

  if (to) {
    const nextDay = new Date(`${to}T00:00:00.000Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    endDate = localDateToUTC(
      nextDay.toISOString().slice(0, 10)
    );
  }

  const range = {};

  if (startDate) {
    range.$gte = startDate;
  }

  if (endDate) {
    range.$lt = endDate;
  }

  return range;
};

// Create a date filter for a model.
const createDateMatch = (
  dateField,
  dateRange,
  fallbackToCreatedAt = false
) => {
  if (!dateRange) {
    return {};
  }

  if (!fallbackToCreatedAt) {
    return {
      [dateField]: dateRange,
    };
  }

  return {
    $or: [
      {
        [dateField]: dateRange,
      },
      {
        [dateField]: null,
        createdAt: dateRange,
      },
    ],
  };
};

// Count records by status.
const getStatusReport = async (Model, dateMatch, statusField = "status") => {
  return Model.aggregate([
    {
      $match: dateMatch,
    },
    {
      $group: {
        _id: `$${statusField}`,
        count: {
          $sum: 1,
        },
      },
    },
    {
      $sort: {
        _id: 1,
      },
    },
  ]);
};

// GET /api/admin/reports
// Admin-only hospital reports.
const getHospitalReports = async (req, res, next) => {
  try {
    const { from, to } = req.query;

    let dateRange;

    try {
      dateRange = buildDateRange(from, to);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    // Each module uses its actual operational date field.
    const userMatch = createDateMatch("createdAt", dateRange);
    const patientMatch = createDateMatch("createdAt", dateRange);
    const doctorMatch = createDateMatch("createdAt", dateRange);
    const departmentMatch = createDateMatch("createdAt", dateRange);

    const appointmentMatch = createDateMatch(
      "appointmentDate",
      dateRange
    );

    const labRequestMatch = createDateMatch(
      "requestedAt",
      dateRange
    );

    const labReportMatch = createDateMatch(
      "reportedAt",
      dateRange,
      true
    );

    const prescriptionMatch = createDateMatch(
      "prescribedAt",
      dateRange
    );

    const pregnancyMatch = createDateMatch(
      "createdAt",
      dateRange
    );

    const bloodRequestMatch = createDateMatch(
      "createdAt",
      dateRange
    );

    const [
      totalUsers,
      totalPatients,
      totalDoctors,
      totalDepartments,
      totalAppointments,
      totalLabRequests,
      totalLabReports,
      totalPrescriptions,
      totalPregnancyProfiles,
      totalBloodRequests,

      appointmentStatus,
      labRequestStatus,
      labReportStatus,
      prescriptionStatus,
      pregnancyStatus,
      pregnancyRiskLevel,
      bloodRequestStatus,
    ] = await Promise.all([
      // Summary counts
      User.countDocuments(userMatch),
      Patient.countDocuments(patientMatch),
      Doctor.countDocuments(doctorMatch),
      Department.countDocuments(departmentMatch),
      Appointment.countDocuments(appointmentMatch),
      LabRequest.countDocuments(labRequestMatch),
      LabReport.countDocuments(labReportMatch),
      Prescription.countDocuments(prescriptionMatch),
      PregnancyProfile.countDocuments(pregnancyMatch),
      BloodRequest.countDocuments(bloodRequestMatch),

      // Status analytics
      getStatusReport(
        Appointment,
        appointmentMatch
      ),

      getStatusReport(
        LabRequest,
        labRequestMatch
      ),

      getStatusReport(
        LabReport,
        labReportMatch,
        "reportStatus"
      ),

      getStatusReport(
        Prescription,
        prescriptionMatch
      ),

      getStatusReport(
        PregnancyProfile,
        pregnancyMatch
      ),

      getStatusReport(
        PregnancyProfile,
        pregnancyMatch,
        "riskLevel"
      ),

      getStatusReport(
        BloodRequest,
        bloodRequestMatch
      ),
    ]);

    return res.status(200).json({
      success: true,
      message: "Hospital reports fetched successfully",

      filters: {
        from: from || null,
        to: to || null,
        timezone: REPORT_TIMEZONE,
      },

      summary: {
        totalUsers,
        totalPatients,
        totalDoctors,
        totalDepartments,
        totalAppointments,
        totalLabRequests,
        totalLabReports,
        totalPrescriptions,
        totalPregnancyProfiles,
        totalBloodRequests,
      },

      reports: {
        appointmentStatus,
        labRequestStatus,
        labReportStatus,
        prescriptionStatus,
        pregnancyStatus,
        pregnancyRiskLevel,
        bloodRequestStatus,
      },
    });
  } catch (error) {
    console.error("Hospital reports error:", error);
    next(error);
  }
};



module.exports = {
  getHospitalReports,
};
