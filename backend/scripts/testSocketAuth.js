
require("dotenv").config();

const { io } = require("socket.io-client");
const readline = require("readline");
const jwt = require("jsonwebtoken");
const https = require("https");
const http = require("http");

const SERVER_URL = "http://localhost:5001";
const LOGIN_URL = `${SERVER_URL}/api/auth/login`;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

function postLogin(email, password) {
  return new Promise((resolve, reject) => {
    const url = new URL(LOGIN_URL);
    const client = url.protocol === "https:" ? https : http;
    const body = JSON.stringify({ email, password });

    const request = client.request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (response) => {
        let data = "";

        response.on("data", (chunk) => {
          data += chunk;
        });

        response.on("end", () => {
          try {
            resolve({
              status: response.statusCode,
              body: JSON.parse(data),
            });
          } catch {
            reject(new Error("Invalid login response"));
          }
        });
      }
    );

    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function testSocket(token, testName, expectedError = null) {
  return new Promise((resolve) => {
    const socket = io(SERVER_URL, {
      auth: { token },
      reconnection: false,
      timeout: 5000,
    });

    let completed = false;

    const timer = setTimeout(() => {
      if (completed) return;
      completed = true;
      socket.disconnect();
      console.log(`❌ ${testName}: Timed out`);
      resolve(false);
    }, 7000);

    socket.on("connect", () => {
      if (completed) return;
      completed = true;
      clearTimeout(timer);

      const passed = expectedError === null;

      console.log(
        passed
          ? `✅ ${testName}: Connection accepted`
          : `❌ ${testName}: Connection unexpectedly accepted`
      );

      socket.disconnect();
      resolve(passed);
    });

    socket.on("connect_error", (error) => {
      if (completed) return;
      completed = true;
      clearTimeout(timer);

      const passed = expectedError === error.message;

      console.log(
        passed
          ? `✅ ${testName}: Connection rejected`
          : `❌ ${testName}: Unexpected rejection`
      );

      console.log("Reason:", error.message);

      socket.disconnect();
      resolve(passed);
    });
  });
}

async function main() {
  try {
    console.log("\n--- MeroAsha Socket.IO Security Tests ---\n");

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured");
    }

    const email = await ask("Login email: ");
    const password = await ask("Login password: ");

    const result = await postLogin(email.trim(), password);

    if (
      result.status !== 200 ||
      !result.body.success ||
      !result.body.token
    ) {
      console.log(
        "\n❌ Login failed:",
        result.body.message || "Unknown error"
      );
      process.exitCode = 1;
      return;
    }

    console.log("\n✅ Login successful");

    const validPassed = await testSocket(
      result.body.token,
      "Valid token"
    );

    const expiredToken = jwt.sign(
      {
        userId: "000000000000000000000000",
        role: "ADMIN",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: -1,
      }
    );

    const expiredPassed = await testSocket(
      expiredToken,
      "Expired token",
      "Authentication token has expired"
    );

    console.log("\n--- Test Summary ---");
    console.log("Valid token:", validPassed ? "PASS" : "FAIL");
    console.log("Expired token:", expiredPassed ? "PASS" : "FAIL");

    if (!validPassed || !expiredPassed) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error("Test error:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}

main();
