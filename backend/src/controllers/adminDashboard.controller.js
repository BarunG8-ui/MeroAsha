
const User = require("../models/User");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Appointment = require("../models/Appointment");
const EmergencyRequest = require("../models/EmergencyRequest");
const LabRequest = require("../models/LabRequest");

const getAdminDashboard = async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalPatients,
      totalDoctors,
      totalDepartments,
      totalAppointments,
      totalEmergencyRequests,
      totalLabRequests,
      appointmentStatus,
      recentUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ active: true }),
      Patient.countDocuments(),
      Doctor.countDocuments(),
      Department.countDocuments(),
      Appointment.countDocuments(),
      EmergencyRequest.countDocuments(),
      LabRequest.countDocuments(),

      Appointment.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      User.find()
        .select("name email role active createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Admin dashboard data fetched successfully",
      statistics: {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        totalPatients,
        totalDoctors,
        totalDepartments,
        totalAppointments,
        totalEmergencyRequests,
        totalLabRequests,
      },
      appointmentStatus,
      recentUsers,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getAdminDashboard };
