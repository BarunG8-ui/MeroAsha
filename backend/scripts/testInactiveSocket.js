
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { io } = require("socket.io-client");

const User = require("../src/models/User");

const SERVER_URL = "http://localhost:5001";

async function testInactiveUser() {
  let testUserId = null;
  let socket = null;
  let testPassed = false;

  try {
    if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
      throw new Error("Missing database URI or JWT secret");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ MongoDB connected");

    // Create a unique temporary test account
    const email = `inactive-test-${Date.now()}@meroasha.local`;
    const passwordHash = await bcrypt.hash(
      crypto.randomBytes(24).toString("hex"),
      12
    );

    const testUser = await User.create({
      name: "Temporary Socket Security Test",
      email,
      passwordHash,
      role: "PATIENT",
      active: false,
    });

    testUserId = testUser._id;

    console.log("✅ Temporary inactive user created");

    // Generate a correctly signed, unexpired JWT
    const token = jwt.sign(
      {
        userId: testUser._id.toString(),
        role: testUser.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );

    console.log("Testing Socket.IO authentication...");

    testPassed = await new Promise((resolve) => {
      let completed = false;

      socket = io(SERVER_URL, {
        auth: { token },
        reconnection: false,
        timeout: 5000,
      });

      const finish = (result) => {
        if (completed) return;
        completed = true;
        clearTimeout(timer);

        socket.disconnect();
        resolve(result);
      };

      const timer = setTimeout(() => {
        console.log("❌ Test timed out");
        finish(false);
      }, 7000);

      socket.on("connect", () => {
        console.log("❌ Inactive user was unexpectedly accepted");
        finish(false);
      });

      socket.on("connect_error", (error) => {
        const passed =
          error.message === "User account is inactive";

        console.log(
          passed
            ? "✅ Inactive user: Connection rejected"
            : "❌ Unexpected rejection"
        );

        console.log("Reason:", error.message);
        finish(passed);
      });
    });

  } catch (error) {
    console.error("Test error:", error.message);
  } finally {
    if (socket) socket.disconnect();

    // Delete only the temporary user created by this test
    if (testUserId) {
      await User.deleteOne({ _id: testUserId });
      console.log("🧹 Temporary test user deleted");
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }

    console.log("\n--- Test Summary ---");
    console.log(
      "Inactive user:",
      testPassed ? "PASS" : "FAIL"
    );

    if (!testPassed) {
      process.exitCode = 1;
    }
  }
}

testInactiveUser();
