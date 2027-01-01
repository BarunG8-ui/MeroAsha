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

const modelPath = path.join(
  __dirname,
  "../src/models/BloodStorageMovement.js"
);

const controller = fs.readFileSync(controllerPath, "utf8");
const routes = fs.readFileSync(routesPath, "utf8");
const model = fs.readFileSync(modelPath, "utf8");

test("Blood Unit Storage Assignment and Transfer", async (t) => {
  await t.test("assignment only permits available, non-expired units", () => {
    assert.match(controller, /unit\.status !== "AVAILABLE"/);
    assert.match(controller, /unit\.expiryDate <= new Date\(\)/);
  });

  await t.test("target storage must be active and operational", () => {
    assert.match(controller, /active: true/);
    assert.match(controller, /equipmentStatus: "OPERATIONAL"/);
  });

  await t.test("duplicate assignment is prevented", () => {
    assert.match(controller, /movementType === "ASSIGNMENT" && unit\.storage/);
  });

  await t.test("transfer requires an existing storage assignment", () => {
    assert.match(controller, /movementType === "TRANSFER" && !unit\.storage/);
  });

  await t.test("unit storage update and movement history use a transaction", () => {
    assert.match(controller, /session\.withTransaction/);
    assert.match(controller, /BloodStorageMovement\.create/);
  });

  await t.test("movement history records source and destination", () => {
    assert.match(model, /fromStorage/);
    assert.match(model, /toStorage/);
    assert.match(model, /movementType/);
    assert.match(model, /movedBy/);
    assert.match(model, /movementRemarks/);
  });

  await t.test("assignment and transfer routes require authorized staff", () => {
    assert.match(
      routes,
      /authorizeRoles\("ADMIN", "BLOOD_BANK_STAFF"\),\s*assignBloodUnitStorage/
    );

    assert.match(
      routes,
      /authorizeRoles\("ADMIN", "BLOOD_BANK_STAFF"\),\s*transferBloodUnitStorage/
    );
  });
});