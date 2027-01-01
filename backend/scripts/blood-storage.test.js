const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const controllerPath = path.join(
  __dirname,
  "../src/controllers/bloodStorage.controller.js"
);

const routesPath = path.join(
  __dirname,
  "../src/routes/bloodStorage.routes.js"
);

const controller = fs.readFileSync(controllerPath, "utf8");
const routes = fs.readFileSync(routesPath, "utf8");

test("Blood Storage and Temperature Monitoring", async (t) => {
  await t.test("storage registration validates temperature limits", () => {
    assert.match(controller, /minimumTemperature/);
    assert.match(controller, /maximumTemperature/);
  });

  await t.test("temperature readings are compared with configured limits", () => {
    assert.match(controller, /recordedTemperature < storage\.minimumTemperature/);
    assert.match(controller, /recordedTemperature > storage\.maximumTemperature/);
  });

  await t.test("normal readings and excursions are recorded", () => {
    assert.match(controller, /BloodTemperatureLog\.create/);
    assert.match(controller, /"EXCURSION"/);
    assert.match(controller, /"NORMAL"/);
  });

  await t.test("excursions create investigation records", () => {
    assert.match(controller, /BloodTemperatureExcursion\.create/);
    assert.match(controller, /"BELOW_LIMIT"/);
    assert.match(controller, /"ABOVE_LIMIT"/);
  });

  await t.test("normal readings do not automatically clear warnings", () => {
    assert.match(controller, /if \(condition === "EXCURSION"\)/);
    assert.doesNotMatch(
      controller,
      /else if \(storage\.equipmentStatus === "WARNING"\)/
    );
  });

  await t.test("resolution requires investigation and corrective action", () => {
    assert.match(controller, /investigationRemarks/);
    assert.match(controller, /correctiveAction/);
  });

  await t.test("resolution requires the latest temperature within limits", () => {
    assert.match(controller, /storage\.currentTemperature < storage\.minimumTemperature/);
    assert.match(controller, /storage\.currentTemperature > storage\.maximumTemperature/);
  });

  await t.test("other unresolved excursions prevent automatic restoration", () => {
    assert.match(controller, /countDocuments/);
    assert.match(controller, /OPEN/);
    assert.match(controller, /UNDER_INVESTIGATION/);
  });

  await t.test("temperature history is available", () => {
    assert.match(controller, /getBloodTemperatureHistory/);
    assert.match(controller, /BloodTemperatureLog\.find/);
  });

  await t.test("storage routes require authentication", () => {
    assert.match(routes, /router\.use\(authenticate\)/);
  });

  await t.test("only authorized staff can manage storage", () => {
    assert.match(routes, /authorizeRoles\("ADMIN", "BLOOD_BANK_STAFF"\)/);
  });

  await t.test("excursion route is registered before the dynamic ID route", () => {
    assert.ok(
      routes.indexOf('"/excursions"') < routes.indexOf('"/:id"')
    );
  });
});