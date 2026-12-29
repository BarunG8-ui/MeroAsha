require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

process.env.NODE_ENV = "test";

const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const TEST_URI = "mongodb://127.0.0.1:27017/meroasha_test";

async function main() {
  let server;
  let safeToDrop = false;

  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured.");
    }

    await mongoose.connect(TEST_URI);

    if (mongoose.connection.name !== "meroasha_test") {
      throw new Error("Safety check failed: wrong database.");
    }

    const existing = await mongoose.connection.db
      .listCollections()
      .toArray();

    if (existing.length > 0) {
      throw new Error(
        "Safety stop: meroasha_test is not empty. Nothing was deleted."
      );
    }

    safeToDrop = true;
    console.log("PASS: Connected to empty meroasha_test.");

    const app = require("../src/app");

    const User = require("../src/models/User");
    const Patient = require("../src/models/Patient");
    const Doctor = require("../src/models/Doctor");
    const Department = require("../src/models/Department");
    const Appointment = require("../src/models/Appointment");

    await Promise.all([
      User.init(),
      Patient.init(),
      Doctor.init(),
      Department.init(),
      Appointment.init(),
    ]);

    console.log("PASS: Model indexes initialized.");

    const department = await Department.create({
      name: "Integration Test Department",
      code: "ITD",
    });

    const makeUser = (name, role) =>
      User.create({
        name,
        email: `${role.toLowerCase()}-${Date.now()}-${Math.random()
          .toString(16)
          .slice(2)}@example.test`,
        passwordHash: "integration-test-placeholder",
        role,
        active: true,
      });

    const admin = await makeUser("Test Admin", "ADMIN");
    const reception = await makeUser("Test Reception", "RECEPTION");
    const nurse = await makeUser("Test Nurse", "NURSE");
    const patientUser = await makeUser("Test Patient", "PATIENT");
    const doctorUser1 = await makeUser("Test Doctor One", "DOCTOR");
    const doctorUser2 = await makeUser("Test Doctor Two", "DOCTOR");

    const patient = await Patient.create({
      userId: patientUser._id,
      patientId: "TEST-PATIENT-API-001",
    });

    const doctor1 = await Doctor.create({
      userId: doctorUser1._id,
      doctorId: "TEST-DOCTOR-API-001",
      departmentId: department._id,
      specialization: "General Medicine",
      qualification: "MBBS",
    });

    const doctor2 = await Doctor.create({
      userId: doctorUser2._id,
      doctorId: "TEST-DOCTOR-API-002",
      departmentId: department._id,
      specialization: "General Medicine",
      qualification: "MBBS",
    });

    const tokenFor = (user) =>
      jwt.sign(
        { userId: user._id.toString() },
        process.env.JWT_SECRET,
        { expiresIn: "10m" }
      );

    const tokens = {
      admin: tokenFor(admin),
      reception: tokenFor(reception),
      nurse: tokenFor(nurse),
      doctor2: tokenFor(doctorUser2),
      patient: tokenFor(patientUser),
      doctor1: tokenFor(doctorUser1),
    };

    const appointmentDate = new Date();
    appointmentDate.setDate(appointmentDate.getDate() + 10);
    appointmentDate.setHours(0, 0, 0, 0);

    let appointmentNumber = 0;

    async function makeAppointment({
      doctor = doctor1,
      status = "BOOKED",
      active = true,
    } = {}) {
      appointmentNumber += 1;

      return Appointment.create({
        appointmentId: `TEST-API-${String(appointmentNumber).padStart(3, "0")}`,
        patientId: patient._id,
        doctorId: doctor._id,
        departmentId: department._id,
        appointmentDate,
        timeSlot: `${String(9 + appointmentNumber).padStart(2, "0")}:00 AM`,
        reason: "Integration test",
        status,
        bookedBy: admin._id,
        active,
      });
    }

    server = http.createServer(app);

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function updateStatus(token, appointmentId, status) {
      const response = await fetch(
        `${baseUrl}/api/appointments/${appointmentId}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status }),
        }
      );

      const body = await response.json();

      return {
        status: response.status,
        body,
      };
    }

    async function getAppointment(token, appointmentId) {
      const response = await fetch(
        `${baseUrl}/api/appointments/${appointmentId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const body = await response.json();
      return { status: response.status, body };
    }

    async function apiRequest(method, path, token, payload) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });

      return {
        status: response.status,
        body: await response.json(),
      };
    }

    const hospitalDateKey = (date = new Date()) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(date);

      const values = Object.fromEntries(
        parts
          .filter((part) => part.type !== "literal")
          .map((part) => [part.type, part.value])
      );

      return `${values.year}-${values.month}-${values.day}`;
    };

    const todayKey = hospitalDateKey();
    const futureDateKey = hospitalDateKey(appointmentDate);

    const hospitalClock = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());

    const clockValues = Object.fromEntries(
      hospitalClock
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)])
    );

    const currentHospitalMinutes =
      clockValues.hour * 60 + clockValues.minute;

    const testSlots = [
      "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM",
      "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
      "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM",
      "04:00 PM", "04:30 PM",
    ];

    const slotMinutes = (slot) => {
      const match = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(slot);
      let hour = Number(match[1]);
      if (match[3] === "PM" && hour !== 12) hour += 12;
      if (match[3] === "AM" && hour === 12) hour = 0;
      return hour * 60 + Number(match[2]);
    };

    const elapsedTestSlot = testSlots
      .filter((slot) => slotMinutes(slot) <= currentHospitalMinutes)
      .at(-1);

    if (!elapsedTestSlot) {
      console.log("SKIP: Elapsed-slot checks (no hospital slot has passed yet).");
    }

    async function check(label, expectedStatus, request) {
      const result = await request;

      assert.equal(
        result.status,
        expectedStatus,
        `${label}: expected HTTP ${expectedStatus}, got ${result.status}. Response: ${JSON.stringify(result.body)}`
      );

      console.log(`PASS: ${label} (HTTP ${result.status})`);
      return result;
    }

    console.log("\n===== APPOINTMENT READ ACCESS TESTS =====");

    const readableAppointment = await makeAppointment();

    await check(
      "PATIENT can read own appointment",
      200,
      getAppointment(tokens.patient, readableAppointment._id)
    );

    await check(
      "DOCTOR can read assigned appointment",
      200,
      getAppointment(tokens.doctor1, readableAppointment._id)
    );

    const anotherDoctorAppointment = await makeAppointment({
      doctor: doctor2,
    });

    await check(
      "DOCTOR cannot read another doctor's appointment",
      403,
      getAppointment(tokens.doctor1, anotherDoctorAppointment._id)
    );

    await check(
      "NURSE cannot read appointment through single-record endpoint",
      403,
      getAppointment(tokens.nurse, readableAppointment._id)
    );

    console.log("\n===== APPOINTMENT TIME VALIDATION TESTS =====");

    if (elapsedTestSlot) {
      await check(
        "Patient cannot book an elapsed slot today",
        400,
        apiRequest("POST", "/api/appointments", tokens.patient, {
          doctorId: doctor1._id,
          departmentId: department._id,
          appointmentDate: todayKey,
          timeSlot: elapsedTestSlot,
          reason: "Past-slot integration test",
        })
      );
    }

    const futureBooking = await check(
      "Patient can book a future appointment slot",
      201,
      apiRequest("POST", "/api/appointments", tokens.patient, {
        doctorId: doctor1._id,
        departmentId: department._id,
        appointmentDate: futureDateKey,
        timeSlot: "09:00 AM",
        reason: "Future-slot integration test",
      })
    );

    assert.equal(futureBooking.body.appointment.status, "BOOKED");

    const todayAvailability = await check(
      "Today's availability endpoint returns successfully",
      200,
      apiRequest(
        "GET",
        `/api/appointments/availability?doctorId=${doctor1._id}&date=${todayKey}`,
        tokens.patient
      )
    );

    if (elapsedTestSlot) {
      const elapsedSlot = todayAvailability.body.slots.find(
        (slot) => slot.timeSlot === elapsedTestSlot
      );

      assert.ok(elapsedSlot, "Expected elapsed test slot in the slot list.");
      assert.equal(
        elapsedSlot.available,
        false,
        "An elapsed slot must not be available: " + elapsedTestSlot
      );
      console.log(`PASS: Elapsed ${elapsedTestSlot} slot is unavailable.`);

      const rescheduleTarget = await makeAppointment();

      await check(
        "Admin cannot reschedule an appointment to an elapsed slot",
        400,
        apiRequest(
          "PATCH",
          `/api/appointments/${rescheduleTarget._id}/reschedule`,
          tokens.admin,
          {
            doctorId: doctor1._id,
            departmentId: department._id,
            appointmentDate: todayKey,
            timeSlot: elapsedTestSlot,
          }
        )
      );
    }

    console.log("\n===== APPOINTMENT API TESTS =====");

    const adminAppointment = await makeAppointment();

    const adminResult = await check(
      "ADMIN can confirm a booked appointment",
      200,
      updateStatus(tokens.admin, adminAppointment._id, "CONFIRMED")
    );

    assert.equal(
      adminResult.body.appointment.status,
      "CONFIRMED"
    );

    const receptionAppointment = await makeAppointment();

    await check(
      "RECEPTION can confirm a booked appointment",
      200,
      updateStatus(
        tokens.reception,
        receptionAppointment._id,
        "CONFIRMED"
      )
    );

    const forbiddenAppointment = await makeAppointment();

    await check(
      "RECEPTION cannot start a consultation directly",
      403,
      updateStatus(
        tokens.reception,
        forbiddenAppointment._id,
        "IN_CONSULTATION"
      )
    );

    const doctorAppointment = await makeAppointment({
      status: "CHECKED_IN",
    });

    await check(
      "DOCTOR can start consultation for own appointment",
      200,
      updateStatus(
        tokens.doctor1,
        doctorAppointment._id,
        "IN_CONSULTATION"
      )
    );

    const otherDoctorAppointment = await makeAppointment({
      doctor: doctor2,
      status: "CHECKED_IN",
    });

    await check(
      "DOCTOR cannot update another doctor's appointment",
      403,
      updateStatus(
        tokens.doctor1,
        otherDoctorAppointment._id,
        "IN_CONSULTATION"
      )
    );

    const patientAppointment = await makeAppointment();

    await check(
      "PATIENT cannot use the staff status endpoint",
      403,
      updateStatus(
        tokens.patient,
        patientAppointment._id,
        "CONFIRMED"
      )
    );

    const inactiveAppointment = await makeAppointment({
      active: false,
    });

    await check(
      "Inactive appointment cannot be updated",
      400,
      updateStatus(
        tokens.admin,
        inactiveAppointment._id,
        "CONFIRMED"
      )
    );

    const completedAppointment = await makeAppointment({
      status: "COMPLETED",
    });

    await check(
      "Completed appointment cannot be reopened",
      403,
      updateStatus(
        tokens.admin,
        completedAppointment._id,
        "BOOKED"
      )
    );


    // Competing transitions must not both overwrite the same old status.
    const raceAppointment = await makeAppointment();

    const raceResults = await Promise.all([
      updateStatus(tokens.admin, raceAppointment._id, "CANCELLED"),
      updateStatus(tokens.admin, raceAppointment._id, "NO_SHOW"),
    ]);

    const successfulUpdates = raceResults.filter(
      (result) => result.status === 200
    );

    assert.equal(
      successfulUpdates.length,
      1,
      "Exactly one competing status update should succeed."
    );

    const finalRaceAppointment = await Appointment.findById(
      raceAppointment._id
    );

    assert.ok(
      ["CANCELLED", "NO_SHOW"].includes(finalRaceAppointment.status),
      "Final status must be one of the two requested terminal statuses."
    );

    assert.equal(finalRaceAppointment.active, false);

    console.log(
      "PASS: Competing status updates cannot overwrite each other."
    );

    console.log("\nALL APPOINTMENT API TESTS PASSED.");
  } catch (error) {
    console.error("\nTEST FAILURE:", error.message);
    process.exitCode = 1;
  } finally {
    if (server?.listening) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (mongoose.connection.readyState === 1) {
      if (safeToDrop) {
        await mongoose.connection.dropDatabase();
        console.log("Test database cleaned.");
      }

      await mongoose.disconnect();
    }
  }
}

main();
