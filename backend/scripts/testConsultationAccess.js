
const readline = require("readline");
const { stdin, stdout } = require("process");
const { spawnSync } = require("child_process");

const BASE_URL = "http://localhost:5001/api";

const rl = readline.createInterface({
  input: stdin,
  output: stdout,
});

function ask(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

// Hide password input in the terminal
async function askHidden(question) {
  if (!stdin.isTTY) {
    throw new Error("Password input requires an interactive terminal.");
  }

  stdout.write(question);
  spawnSync("stty", ["-echo"], { stdio: "inherit" });

  try {
    return await ask("");
  } finally {
    spawnSync("stty", ["echo"], { stdio: "inherit" });
    stdout.write("\n");
  }
}

async function login(label) {
  console.log(`\n--- ${label} login ---`);

  const email = (await ask("Email: ")).trim();
  const password = await askHidden("Password: ");

  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok || !data.token) {
    throw new Error(
      `${label} login failed: ${data.message || response.status}`
    );
  }

  console.log(`${label} login successful. Role: ${data.user.role}`);

  return {
    token: data.token,
    role: data.user.role,
  };
}

async function checkAccess(label, consultationId, token, expectedStatus) {
  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${BASE_URL}/consultations/${consultationId}`,
    { headers }
  );

  const passed = response.status === expectedStatus;

  console.log(
    `${passed ? "PASS" : "FAIL"} | ${label} | Expected ${expectedStatus}, received ${response.status}`
  );

  if (!passed) {
    const data = await response.json().catch(() => ({}));
    console.log("Response:", data.message || "No response message");
  }

  return passed;
}

async function main() {
  let passed = 0;
  let failed = 0;

  try {
    console.log("\n====================================");
    console.log(" MEROASHA CONSULTATION ACCESS TEST");
    console.log("====================================");

    const consultationId = (
      await ask("\nEnter MongoDB consultation _id: ")
    ).trim();

    if (!/^[a-fA-F0-9]{24}$/.test(consultationId)) {
      throw new Error("Invalid MongoDB consultation ID.");
    }

    const admin = await login("ADMIN");
    const patientA = await login("PATIENT A (OWNER)");
    const patientB = await login("PATIENT B (OTHER)");
    const doctorA = await login("DOCTOR A (ASSIGNED)");
    const doctorB = await login("DOCTOR B (OTHER)");

    const tests = [
      {
        label: "Unauthenticated access",
        token: null,
        expected: 401,
      },
      {
        label: "Admin access",
        token: admin.token,
        expected: 200,
      },
      {
        label: "Patient A - owner access",
        token: patientA.token,
        expected: 200,
      },
      {
        label: "Patient B - another patient's record",
        token: patientB.token,
        expected: 403,
      },
      {
        label: "Doctor A - assigned consultation",
        token: doctorA.token,
        expected: 200,
      },
      {
        label: "Doctor B - another doctor's consultation",
        token: doctorB.token,
        expected: 403,
      },
    ];

    console.log("\n====================================");
    console.log(" RUNNING ACCESS TESTS");
    console.log("====================================\n");

    for (const test of tests) {
      const result = await checkAccess(
        test.label,
        consultationId,
        test.token,
        test.expected
      );

      if (result) passed++;
      else failed++;
    }

    console.log("\n====================================");
    console.log(" TEST SUMMARY");
    console.log("====================================");
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Total:  ${passed + failed}`);

    if (failed > 0) {
      console.log("\nConsultation access tests need attention.");
      process.exitCode = 1;
    } else {
      console.log("\nAll consultation access tests passed.");
    }
  } catch (error) {
    console.error("\nTest execution failed:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}

main();
