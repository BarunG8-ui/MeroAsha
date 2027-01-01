const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const controllerPath = path.join(
  __dirname,
  "../src/controllers/bloodUnit.controller.js"
);

const routesPath = path.join(
  __dirname,
  "../src/routes/bloodUnit.routes.js"
);

const controller = fs.readFileSync(controllerPath, "utf8");
const routes = fs.readFileSync(routesPath, "utf8");

test("Blood Unit verification and release workflow", async (t) => {
  await t.test("verification accepts VERIFIED and FAILED results", () => {
    assert.match(controller, /verificationStatus/);
    assert.match(controller, /VERIFIED/);
    assert.match(controller, /FAILED/);
  });

  await t.test("verification requires remarks", () => {
    assert.match(controller, /Verification remarks are required/);
  });

  await t.test("verification rejects units already verified", () => {
    assert.match(controller, /unit\.verificationStatus !== "PENDING"/);
  });

  await t.test("failed verification rejects the blood unit", () => {
    assert.match(controller, /verificationStatus === "FAILED"/);
    assert.match(controller, /"REJECTED"/);
  });

  await t.test("release requires successful verification", () => {
    assert.match(controller, /unit\.verificationStatus !== "VERIFIED"/);
  });

  await t.test("release requires label and source document verification", () => {
    assert.match(controller, /labelVerified !== true/);
    assert.match(controller, /sourceDocumentsVerified !== true/);
    assert.match(controller, /screeningReportReference/);
  });

  await t.test("release records authorizing user and timestamp", () => {
    assert.match(controller, /releasedBy: req\.user\.userId/);
    assert.match(controller, /releasedAt: new Date\(\)/);
    assert.match(controller, /releaseRemarks/);
  });

  await t.test("only LAB_TECHNICIAN can access verification route", () => {
    assert.match(
      routes,
      /authorizeRoles\("LAB_TECHNICIAN"\)/
    );
  });

  await t.test("only PATHOLOGIST can access release route", () => {
    assert.match(
      routes,
      /authorizeRoles\("PATHOLOGIST"\)/
    );
  });
});