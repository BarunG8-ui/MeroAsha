
const mongoose = require("mongoose");

const Appointment = require("../models/Appointment");
const Patient = require("../models/Patient");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const AuditLog = require("../models/AuditLog");

const emitReportsUpdated = require("../utils/reportEvents");

const {
  sendAppointmentConfirmationEmail,
} = require("../services/email.service");

// ============================================================
// CONSTANTS
// ============================================================

const DEFAULT_TIME_SLOTS = [
  "09:00 AM",
  "09:30 AM",
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "11:30 AM",
  "12:00 PM",
  "12:30 PM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
  "04:30 PM",
];

const ALLOWED_APPOINTMENT_STATUSES = [
  "BOOKED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_CONSULTATION",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

// ============================================================
// HELPERS
// ============================================================

const isValidObjectId = (id) =>
  typeof id === "string" && mongoose.isValidObjectId(id);

const HOSPITAL_TIMEZONE = "Asia/Kolkata";

const getHospitalDateString = (dateValue) => {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);

  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOSPITAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = {};
  parts.forEach((part) => {
    if (part.type !== "literal") values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

// Convert an IST calendar date into its UTC representation.
const hospitalDateToUTC = (dateString) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    return null;
  }

  const targetUTC = Date.UTC(year, month - 1, day);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOSPITAL_TIMEZONE,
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
    if (part.type !== "literal") values[part.type] = Number(part.value);
  });

  const representedUTC = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour,
    values.minute,
    values.second
  );

  return new Date(targetUTC - (representedUTC - targetUTC));
};

const getDayRange = (dateValue) => {
  if (!dateValue) return null;

  const dateString = String(dateValue);
  const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ? dateString
    : getHospitalDateString(dateValue);

  if (!calendarDate) return null;

  const startDate = hospitalDateToUTC(calendarDate);
  if (!startDate) return null;

  const [year, month, day] = calendarDate.split("-").map(Number);
  const nextCalendarDay = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDateString = [
    nextCalendarDay.getUTCFullYear(),
    String(nextCalendarDay.getUTCMonth() + 1).padStart(2, "0"),
    String(nextCalendarDay.getUTCDate()).padStart(2, "0"),
  ].join("-");

  const endDate = hospitalDateToUTC(nextDateString);
  if (!endDate) return null;

  return { startDate, endDate };
};

const getHospitalTodayStart = () => {
  const todayString = getHospitalDateString(new Date());
  return hospitalDateToUTC(todayString);
};

// Convert an appointment's IST date and 12-hour time slot to a UTC Date.
const getHospitalSlotDateTime = (dateValue, timeSlot) => {
  const range = getDayRange(dateValue);
  if (!range) return null;

  const match = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(timeSlot);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours < 1 || hours > 12 || minutes > 59) return null;

  if (match[3] === "PM" && hours !== 12) hours += 12;
  if (match[3] === "AM" && hours === 12) hours = 0;

  const dateKey = getHospitalDateString(range.startDate);
  const [year, month, day] = dateKey.split("-").map(Number);

  // IST is UTC+05:30.
  return new Date(
    Date.UTC(year, month - 1, day, hours, minutes) - (330 * 60 * 1000)
  );
};

const populateAppointment = (query) =>
  query
    .populate({
      path: "patientId",
      populate: {
        path: "userId",
        select: "name email phone",
      },
    })
    .populate({
      path: "doctorId",
      select:
        "doctorId specialization qualification consultationFee userId departmentId",
      populate: {
        path: "userId",
        select: "name email phone",
      },
    })
    .populate("departmentId", "name code description location floor");

const generateAppointmentId = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const appointmentId = `APT-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const exists = await Appointment.exists({ appointmentId });

    if (!exists) {
      return appointmentId;
    }
  }

  throw new Error("Unable to generate a unique appointment ID");
};

// ============================================================
// CREATE APPOINTMENT
// POST /api/appointments
// ============================================================

const createAppointment = async (req, res, next) => {
  try {
    const {
      doctorId,
      departmentId,
      appointmentDate,
      timeSlot,
      reason,
      notes,
    } = req.body;

    if (!doctorId || !departmentId || !appointmentDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message:
          "Doctor, department, appointment date and time slot are required",
      });
    }

    if (!isValidObjectId(String(doctorId))) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    if (!isValidObjectId(String(departmentId))) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID",
      });
    }

    const patient = await Patient.findOne({
      userId: req.user._id,
      active: true,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const doctor = await Doctor.findOne({
      _id: doctorId,
      active: true,
    })
      .populate("userId", "name email phone role active")
      .populate("departmentId", "name code");

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found or inactive",
      });
    }

    if (
      !doctor.userId ||
      doctor.userId.role !== "DOCTOR" ||
      doctor.userId.active !== true
    ) {
      return res.status(403).json({
        success: false,
        message: "Doctor account is inactive or unavailable.",
      });
    }

    if (doctor.availableForConsultation === false) {
      return res.status(400).json({
        success: false,
        message: "Doctor is currently unavailable for consultation",
      });
    }

    const department = await Department.findOne({
      _id: departmentId,
      active: true,
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found or inactive",
      });
    }

    if (
      String(doctor.departmentId?._id || doctor.departmentId) !==
      String(department._id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Selected department does not match the doctor's assigned department.",
      });
    }


    const dateRange = getDayRange(appointmentDate);

    if (!dateRange) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    const { startDate: selectedDate } = dateRange;

    const today = getHospitalTodayStart();

    if (selectedDate < today) {
      return res.status(400).json({
        success: false,
        message: "Appointment date cannot be in the past",
      });
    }

    if (!DEFAULT_TIME_SLOTS.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment time slot",
      });
    }

    const requestedSlotDateTime = getHospitalSlotDateTime(
      appointmentDate,
      timeSlot
    );

    if (!requestedSlotDateTime || requestedSlotDateTime <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Selected appointment time has already passed.",
      });
    }

    const duplicateFilter = {
      appointmentDate: selectedDate,
      timeSlot,
      active: true,
      status: { $nin: ["CANCELLED", "NO_SHOW"] },
    };

    const doctorAlreadyBooked = await Appointment.findOne({
      ...duplicateFilter,
      doctorId: doctor._id,
    });

    if (doctorAlreadyBooked) {
      return res.status(409).json({
        success: false,
        message: "Selected appointment slot is already booked",
      });
    }

    const patientAlreadyBooked = await Appointment.findOne({
      ...duplicateFilter,
      patientId: patient._id,
    });

    if (patientAlreadyBooked) {
      return res.status(409).json({
        success: false,
        message: "You already have an appointment at this time",
      });
    }

    const appointmentId = await generateAppointmentId();

    const appointment = await Appointment.create({
      appointmentId,
      patientId: patient._id,
      doctorId: doctor._id,
      departmentId: department._id,
      appointmentDate: selectedDate,
      timeSlot,
      reason: reason || "",
      notes: notes || "",
      status: "BOOKED",
      bookedBy: req.user._id,
      active: true,
    });

    // Notify administrators that reports need refreshing.
    emitReportsUpdated(req, "Appointment", "created");

    const populatedAppointment = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    let emailSent = false;

    try {
      const patientUser = patient.userId
        ? await require("../models/User").findById(patient.userId)
        : req.user;

      if (patientUser?.email) {
        await sendAppointmentConfirmationEmail({
          patientEmail: patientUser.email,
          patientName: patientUser.name || "Patient",
          appointment: populatedAppointment,
        });

        emailSent = true;
      }
    } catch (emailError) {
      // Appointment creation must succeed even if email delivery fails.
      console.error(
        "Appointment confirmation email failed:",
        emailError.message
      );
    }

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      emailSent,
      appointmentToken: appointmentId,
      appointment: populatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};


// ============================================================
// ADMIN → CREATE APPOINTMENT FOR AN EXISTING PATIENT
// POST /api/appointments/admin
// ============================================================

const createAppointmentByAdmin = async (req, res, next) => {
  try {
    const {
      patientId,
      doctorId,
      departmentId,
      appointmentDate,
      timeSlot,
      reason,
      notes,
    } = req.body;

    if (!patientId || !doctorId || !departmentId || !appointmentDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: "Patient, doctor, department, date and time slot are required",
      });
    }

    for (const [field, value] of Object.entries({
      patientId,
      doctorId,
      departmentId,
    })) {
      if (!isValidObjectId(String(value))) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${field}`,
        });
      }
    }

    const patient = await Patient.findOne({
      _id: patientId,
      active: true,
    }).populate("userId", "name email phone role active");

    if (!patient || !patient.userId ||
        patient.userId.role !== "PATIENT" ||
        patient.userId.active === false) {
      return res.status(404).json({
        success: false,
        message: "Active patient account not found",
      });
    }

    const doctor = await Doctor.findOne({
      _id: doctorId,
      active: true,
    })
      .populate("userId", "name email phone role active")
      .populate("departmentId", "name code");

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found or inactive",
      });
    }

    if (
      !doctor.userId ||
      doctor.userId.role !== "DOCTOR" ||
      doctor.userId.active !== true
    ) {
      return res.status(403).json({
        success: false,
        message: "Doctor account is inactive or unavailable.",
      });
    }

    if (doctor.availableForConsultation === false) {
      return res.status(400).json({
        success: false,
        message: "Doctor is currently unavailable for consultation",
      });
    }

    const department = await Department.findOne({
      _id: departmentId,
      active: true,
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found or inactive",
      });
    }

    if (
      String(doctor.departmentId?._id || doctor.departmentId) !==
      String(department._id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Selected department does not match the doctor's assigned department.",
      });
    }


    const dateRange = getDayRange(appointmentDate);

    if (!dateRange) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    const { startDate: selectedDate } = dateRange;
    const today = getHospitalTodayStart();

    if (selectedDate < today) {
      return res.status(400).json({
        success: false,
        message: "Appointment date cannot be in the past",
      });
    }

    if (!DEFAULT_TIME_SLOTS.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment time slot",
      });
    }

    const requestedSlotDateTime = getHospitalSlotDateTime(
      appointmentDate,
      timeSlot
    );

    if (!requestedSlotDateTime || requestedSlotDateTime <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Selected appointment time has already passed.",
      });
    }

    const duplicateFilter = {
      appointmentDate: selectedDate,
      timeSlot,
      active: true,
      status: { $nin: ["CANCELLED", "NO_SHOW"] },
    };

    const doctorAlreadyBooked = await Appointment.findOne({
      ...duplicateFilter,
      doctorId: doctor._id,
    });

    if (doctorAlreadyBooked) {
      return res.status(409).json({
        success: false,
        message: "Selected doctor slot is already booked",
      });
    }

    const patientAlreadyBooked = await Appointment.findOne({
      ...duplicateFilter,
      patientId: patient._id,
    });

    if (patientAlreadyBooked) {
      return res.status(409).json({
        success: false,
        message: "Patient already has an appointment at this time",
      });
    }

    const appointment = await Appointment.create({
      appointmentId: await generateAppointmentId(),
      patientId: patient._id,
      doctorId: doctor._id,
      departmentId: department._id,
      appointmentDate: selectedDate,
      timeSlot,
      reason: reason || "",
      notes: notes || "",
      status: "BOOKED",
      bookedBy: req.user._id,
      active: true,
    });

    emitReportsUpdated(req, "Appointment", "created");

    const populatedAppointment = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    let emailSent = false;

    try {
      if (patient.userId.email) {
        await sendAppointmentConfirmationEmail({
          patientEmail: patient.userId.email,
          patientName: patient.userId.name || "Patient",
          appointment: populatedAppointment,
        });
        emailSent = true;
      }
    } catch (emailError) {
      console.error(
        "Admin-created appointment email failed:",
        emailError.message
      );
    }

    return res.status(201).json({
      success: true,
      message: "Appointment created successfully",
      emailSent,
      appointmentToken: appointment.appointmentId,
      appointment: populatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET MY APPOINTMENTS - PATIENT
// GET /api/appointments/my
// ============================================================

const getMyAppointments = async (req, res, next) => {
  try {
    const patient = await Patient.findOne({
      userId: req.user._id,
      active: true,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const appointments = await populateAppointment(
      Appointment.find({
        patientId: patient._id,
        active: true,
      }).sort({
        appointmentDate: -1,
        createdAt: -1,
      })
    );

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET DOCTOR'S OWN APPOINTMENTS
// GET /api/appointments/doctor/my
// ============================================================

const getDoctorAppointments = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({
      userId: req.user._id,
      active: true,
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found",
      });
    }

    const filter = {
      doctorId: doctor._id,
      active: true,
    };

    if (req.query.date) {
      const range = getDayRange(req.query.date);

      if (!range) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment date",
        });
      }

      filter.appointmentDate = {
        $gte: range.startDate,
        $lt: range.endDate,
      };
    }

    const appointments = await populateAppointment(
      Appointment.find(filter).sort({
        appointmentDate: 1,
        timeSlot: 1,
        createdAt: 1,
      })
    );

    /*
     * Keep the MongoDB _id intact.
     * mongoId is an explicit alias for frontend navigation.
     * appointmentId remains the human-readable APT-xxxxxx ID.
     */
    const responseAppointments = appointments.map((appointment) => {
      const record = appointment.toObject();

      return {
        ...record,
        _id: String(appointment._id),
        mongoId: String(appointment._id),
        appointmentMongoId: String(appointment._id),
      };
    });

    return res.status(200).json({
      success: true,
      count: responseAppointments.length,
      appointments: responseAppointments,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET ALL APPOINTMENTS - ADMIN / RECEPTION
// GET /api/appointments
// ============================================================

const getAppointments = async (req, res, next) => {
  try {
    const {
      date,
      status,
      doctorId,
      departmentId,
      patientId,
      includeInactive,
    } = req.query;

    // By default, show active appointments.
    // Admin can request complete history, including cancelled/no-show records.
    const filter = includeInactive === "true" ? {} : { active: true };

    if (date) {
      const range = getDayRange(date);

      if (!range) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment date",
        });
      }

      filter.appointmentDate = {
        $gte: range.startDate,
        $lt: range.endDate,
      };
    }

    if (status) {
      if (!ALLOWED_APPOINTMENT_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment status filter",
        });
      }

      filter.status = status;
    }

    for (const [field, value] of Object.entries({
      doctorId,
      departmentId,
      patientId,
    })) {
      if (value) {
        if (!isValidObjectId(String(value))) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}`,
          });
        }

        filter[field] = value;
      }
    }

    const appointments = await populateAppointment(
      Appointment.find(filter).sort({
        appointmentDate: 1,
        timeSlot: 1,
      })
    );

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET AVAILABLE TIME SLOTS
// GET /api/appointments/availability?doctorId=...&date=...
// ============================================================

const getAvailableSlots = async (req, res, next) => {
  try {
    const { doctorId, date } = req.query;

    if (!doctorId || !date) {
      return res.status(400).json({
        success: false,
        message: "doctorId and date are required",
      });
    }

    if (!isValidObjectId(String(doctorId))) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    const doctor = await Doctor.findOne({
      _id: doctorId,
      active: true,
    }).populate("userId", "name email phone role active");

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found or inactive",
      });
    }

    if (
      !doctor.userId ||
      doctor.userId.role !== "DOCTOR" ||
      doctor.userId.active !== true
    ) {
      return res.status(403).json({
        success: false,
        message: "Doctor account is inactive or unavailable.",
      });
    }

    if (!doctor.availableForConsultation) {
      return res.status(200).json({
        success: true,
        date,
        doctorId,
        slots: [],
        availableSlots: [],
        bookedSlots: [],
        message: "This doctor is currently unavailable for consultation.",
      });
    }

    const range = getDayRange(date);

    if (!range) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    const bookedAppointments = await Appointment.find({
      doctorId,
      appointmentDate: {
        $gte: range.startDate,
        $lt: range.endDate,
      },
      status: { $nin: ["CANCELLED", "NO_SHOW"] },
      active: true,
    }).select("timeSlot");

    const bookedSlots = bookedAppointments.map(
      (appointment) => appointment.timeSlot
    );

    const now = new Date();
    const requestedDateKey = getHospitalDateString(range.startDate);

    const slots = DEFAULT_TIME_SLOTS.map((timeSlot) => {
      const slotDateTime = getHospitalSlotDateTime(
        requestedDateKey,
        timeSlot
      );

      return {
        timeSlot,
        available:
          !bookedSlots.includes(timeSlot) &&
          Boolean(slotDateTime) &&
          slotDateTime > now,
      };
    });

    return res.status(200).json({
      success: true,
      date,
      doctorId,
      slots,
      availableSlots: slots
        .filter((slot) => slot.available)
        .map((slot) => slot.timeSlot),
      bookedSlots,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET APPOINTMENT BY MONGODB ID
// GET /api/appointments/:id
// ============================================================

const getAppointmentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    const appointment = await populateAppointment(
      Appointment.findById(id)
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    // Patients can only view their own appointments.
    if (String(req.user.role).toUpperCase() === "PATIENT") {
      const patient = await Patient.findOne({
        userId: req.user._id,
        active: true,
      });

      if (
        !patient ||
        String(appointment.patientId?._id || appointment.patientId) !==
          String(patient._id)
      ) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this appointment",
        });
      }
    }

    // Doctors can only view appointments assigned to them.
    if (String(req.user.role).toUpperCase() === "DOCTOR") {
      const doctor = await Doctor.findOne({
        userId: req.user._id,
        active: true,
      });

      if (
        !doctor ||
        String(appointment.doctorId?._id || appointment.doctorId) !==
          String(doctor._id)
      ) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this appointment",
        });
      }
    }

    return res.status(200).json({
      success: true,
      appointment,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// CANCEL MY APPOINTMENT
// PATCH /api/appointments/:id/cancel
// ============================================================

const cancelMyAppointment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { cancellationReason } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    const patient = await Patient.findOne({
      userId: req.user._id,
      active: true,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const appointment = await Appointment.findOne({
      _id: id,
      patientId: patient._id,
      active: true,
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (
      ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(appointment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This appointment cannot be cancelled in its current status",
      });
    }

    appointment.status = "CANCELLED";
    appointment.cancelledBy = req.user._id;
    appointment.cancellationReason =
      cancellationReason || "Cancelled by patient";
    appointment.active = false;

    await appointment.save();

    // Notify administrators that reports need refreshing.
    emitReportsUpdated(req, "Appointment", "cancelled");

    const updatedAppointment = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    return res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      appointment: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};


// ============================================================
// ADMIN → RESCHEDULE APPOINTMENT
// PATCH /api/appointments/:id/reschedule
// ============================================================

const rescheduleAppointmentByAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { doctorId, departmentId, appointmentDate, timeSlot } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    if (!doctorId || !departmentId || !appointmentDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: "Doctor, department, date and time slot are required",
      });
    }

    if (!isValidObjectId(String(doctorId)) ||
        !isValidObjectId(String(departmentId))) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor or department ID",
      });
    }

    const appointment = await Appointment.findById(id);

    if (!appointment || appointment.active === false) {
      return res.status(404).json({
        success: false,
        message: "Active appointment not found",
      });
    }

    if (!["BOOKED", "CONFIRMED"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Only booked or confirmed appointments can be rescheduled",
      });
    }

    const doctor = await Doctor.findOne({
      _id: doctorId,
      active: true,
    }).populate("userId", "name email phone role active");

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found or inactive",
      });
    }

    if (
      !doctor.userId ||
      doctor.userId.role !== "DOCTOR" ||
      doctor.userId.active !== true
    ) {
      return res.status(403).json({
        success: false,
        message: "Doctor account is inactive or unavailable.",
      });
    }

    if (doctor.availableForConsultation === false) {
      return res.status(400).json({
        success: false,
        message: "Doctor is currently unavailable for consultation",
      });
    }

    const department = await Department.findOne({
      _id: departmentId,
      active: true,
    });

    if (!department) {
      return res.status(404).json({
        success: false,
        message: "Department not found or inactive",
      });
    }

    if (
      String(doctor.departmentId?._id || doctor.departmentId) !==
      String(department._id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Selected department does not match the doctor's assigned department.",
      });
    }


    const dateRange = getDayRange(appointmentDate);

    if (!dateRange) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    const { startDate: selectedDate, endDate } = dateRange;
    const todayDate = getHospitalTodayStart();

    if (selectedDate < todayDate) {
      return res.status(400).json({
        success: false,
        message: "Appointment date cannot be in the past",
      });
    }

    if (!DEFAULT_TIME_SLOTS.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment time slot",
      });
    }

    const requestedSlotDateTime = getHospitalSlotDateTime(
      appointmentDate,
      timeSlot
    );

    if (!requestedSlotDateTime || requestedSlotDateTime <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Selected appointment time has already passed.",
      });
    }

    const duplicateFilter = {
      _id: { $ne: appointment._id },
      appointmentDate: {
        $gte: selectedDate,
        $lt: endDate,
      },
      timeSlot,
      active: true,
      status: { $nin: ["CANCELLED", "NO_SHOW"] },
    };

    const doctorConflict = await Appointment.findOne({
      ...duplicateFilter,
      doctorId: doctor._id,
    });

    if (doctorConflict) {
      return res.status(409).json({
        success: false,
        message: "Selected doctor slot is already booked",
      });
    }

    const patientConflict = await Appointment.findOne({
      ...duplicateFilter,
      patientId: appointment.patientId,
    });

    if (patientConflict) {
      return res.status(409).json({
        success: false,
        message: "Patient already has another appointment at this time",
      });
    }

    // Capture the original appointment values before updating.
    const previousAppointment = {
      doctorId: appointment.doctorId.toString(),
      departmentId: appointment.departmentId.toString(),
      appointmentDate: appointment.appointmentDate.toISOString(),
      timeSlot: appointment.timeSlot,
    };

    appointment.doctorId = doctor._id;
    appointment.departmentId = department._id;
    appointment.appointmentDate = selectedDate;
    appointment.timeSlot = timeSlot;

    await appointment.save();

    // Record the successful rescheduling in the existing audit system.
    let auditLogged = false;

    try {
      await AuditLog.create({
        actorId: req.user._id,
        actorName: req.user.name || req.user.email || "Administrator",
        actorEmail: req.user.email,
        actorRole: String(req.user.role || "ADMIN").toUpperCase(),
        action: "RESCHEDULE",
        module: "APPOINTMENT",
        description: `Appointment ${appointment.appointmentId} was rescheduled.`,
        resourceType: "Appointment",
        resourceId: appointment._id.toString(),
        metadata: {
          appointmentId: appointment.appointmentId,
          patientId: appointment.patientId.toString(),
          previous: previousAppointment,
          updated: {
            doctorId: doctor._id.toString(),
            departmentId: department._id.toString(),
            appointmentDate: selectedDate.toISOString(),
            timeSlot,
          },
        },
        ipAddress: req.ip,
        userAgent: req.get("user-agent") || null,
        status: "SUCCESS",
      });

      auditLogged = true;
    } catch (auditError) {
      // Do not report a failed reschedule when the appointment itself
      // was already saved. Explicitly report the audit logging failure.
      console.error(
        "Appointment rescheduled, but audit logging failed:",
        auditError.message
      );
    }

    emitReportsUpdated(req, "Appointment", "rescheduled");

    const updatedAppointment = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    return res.status(200).json({
      success: true,
      message: auditLogged
        ? "Appointment rescheduled successfully and audit history recorded."
        : "Appointment rescheduled, but audit history could not be recorded. Please contact the administrator.",
      auditLogged,
      appointment: updatedAppointment,
    });
  } catch (error) {
    // Handle database-level booking conflicts during rescheduling.
    if (error.code === 11000) {
      const duplicateFields = Object.keys(error.keyPattern || {});

      let message = "The requested appointment slot is already occupied.";

      if (duplicateFields.includes("doctorId")) {
        message = "Selected doctor slot has just been booked. Please choose another slot.";
      } else if (duplicateFields.includes("patientId")) {
        message = "Patient already has another appointment at this time.";
      }

      return res.status(409).json({
        success: false,
        message,
        fields: duplicateFields,
      });
    }

    next(error);
  }
};

// ============================================================
// UPDATE APPOINTMENT STATUS
// PATCH /api/appointments/:id/status
// ============================================================

const updateAppointmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const role = String(req.user.role || "").toUpperCase();

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    if (!ALLOWED_APPOINTMENT_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment status",
      });
    }

    const appointment = await Appointment.findById(id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (appointment.active === false) {
      return res.status(400).json({
        success: false,
        message: "Inactive appointments cannot be updated",
      });
    }

    // Verify that the doctor owns this appointment and has an
    // active linked User account with the correct role.
    if (role === "DOCTOR") {
      const doctor = await Doctor.findOne({
        userId: req.user._id,
        active: true,
      }).populate("userId", "role active");

      if (
        !doctor ||
        !doctor.userId ||
        doctor.userId.role !== "DOCTOR" ||
        doctor.userId.active !== true
      ) {
        return res.status(403).json({
          success: false,
          message: "Active doctor account required",
        });
      }

      if (String(appointment.doctorId) !== String(doctor._id)) {
        return res.status(403).json({
          success: false,
          message: "You cannot update another doctor's appointment",
        });
      }
    }

    // Repeating the current status is an idempotent operation.
    if (appointment.status === status) {
      return res.status(200).json({
        success: true,
        message: "Appointment already has this status",
        appointment: await populateAppointment(
          Appointment.findById(appointment._id)
        ),
      });
    }

    const transitions = {
      BOOKED: ["CONFIRMED", "CANCELLED", "NO_SHOW"],
      CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
      CHECKED_IN: ["IN_CONSULTATION", "CANCELLED", "NO_SHOW"],
      IN_CONSULTATION: ["COMPLETED"],
      COMPLETED: [],
      CANCELLED: [],
      NO_SHOW: [],
    };

    const allowedTransitions = {
      ADMIN: transitions,
      RECEPTION: {
        BOOKED: ["CONFIRMED", "CANCELLED", "NO_SHOW"],
        CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
      },
      DOCTOR: {
        CONFIRMED: ["NO_SHOW"],
        CHECKED_IN: ["IN_CONSULTATION", "NO_SHOW"],
        IN_CONSULTATION: ["COMPLETED"],
      },
    };

    const permittedNextStatuses = allowedTransitions[role]?.[
      appointment.status
    ] || [];

    if (!permittedNextStatuses.includes(status)) {
      return res.status(403).json({
        success: false,
        message: `Role ${role} cannot change appointment from ${appointment.status} to ${status}`,
      });
    }

    // Capture the status that was validated above.
    const previousStatus = appointment.status;

    // Build the update without saving the previously-read document.
    const updateFields = {
      status,
    };

    if (status === "CONFIRMED") {
      updateFields.confirmedAt = new Date();
    }

    if (status === "CHECKED_IN") {
      updateFields.checkedInAt = new Date();
    }

    if (status === "IN_CONSULTATION") {
      updateFields.consultationStartedAt = new Date();
    }

    if (status === "COMPLETED") {
      updateFields.completedAt = new Date();
    }

    if (status === "CANCELLED") {
      updateFields.cancelledBy = req.user._id;
      updateFields.active = false;
    }

    if (status === "NO_SHOW") {
      updateFields.active = false;
    }

    // Atomic compare-and-update:
    // succeeds only if the appointment still has previousStatus.
    const atomicUpdate = await Appointment.findOneAndUpdate(
      {
        _id: appointment._id,
        status: previousStatus,
        active: true,
      },
      {
        $set: updateFields,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!atomicUpdate) {
      // Another request may have completed the same transition.
      const latestAppointment = await Appointment.findById(
        appointment._id
      );

      if (latestAppointment?.status === status) {
        return res.status(200).json({
          success: true,
          message: "Appointment already has this status",
          appointment: await populateAppointment(
            Appointment.findById(appointment._id)
          ),
        });
      }

      return res.status(409).json({
        success: false,
        message:
          "Appointment was modified by another request. Please refresh and try again.",
      });
    }

    emitReportsUpdated(req, "Appointment", "status_updated");

    const updatedAppointment = await populateAppointment(
      Appointment.findById(appointment._id)
    );

    return res.status(200).json({
      success: true,
      message: "Appointment status updated successfully",
      appointment: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  createAppointmentByAdmin,
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  getAppointments,
  getAvailableSlots,
  getAppointmentById,
  cancelMyAppointment,
  rescheduleAppointmentByAdmin,
  updateAppointmentStatus,
  DEFAULT_TIME_SLOTS,
};
