require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodStorage = require("../src/models/BloodStorage");
const BloodTemperatureLog = require("../src/models/BloodTemperatureLog");
const BloodTemperatureExcursion = require("../src/models/BloodTemperatureExcursion");

const {
  recordBloodTemperature,
  resolveBloodTemperatureExcursion,
} = require("../src/controllers/bloodStorage.controller");

const TEST_DB = "meroasha_blood_storage_phase125_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const staffId = new mongoose.Types.ObjectId();

const createdStorageIds = [];
const createdLogIds = [];
const createdExcursionIds = [];

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  const uri = new URL(process.env.MONGODB_URI);

  if (!["127.0.0.1", "localhost", "::1"].includes(uri.hostname)) {
    throw new Error("Blood Storage tests require local MongoDB");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  await BloodStorage.createIndexes();
  await BloodTemperatureLog.createIndexes();
  await BloodTemperatureExcursion.createIndexes();
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await BloodTemperatureExcursion.deleteMany({
      _id: { $in: createdExcursionIds },
    });

    await BloodTemperatureLog.deleteMany({
      _id: { $in: createdLogIds },
    });

    await BloodStorage.deleteMany({
      _id: { $in: createdStorageIds },
    });

    await mongoose.disconnect();
  }
});

function createRequest(storageId, body = {}, userId = staffId) {
  return {
    params: { id: storageId.toString() },
    body,
    user: { userId },
  };
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function callController(controller, request) {
  const response = createResponse();

  await controller(request, response, (error) => {
    response.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  });

  if (response.body?.data?.temperatureLog?._id) {
    createdLogIds.push(response.body.data.temperatureLog._id);
  }

  if (response.body?.data?.excursion?._id) {
    createdExcursionIds.push(response.body.data.excursion._id);
  }

  if (response.body?.data?._id &&
      response.body.data.constructor?.modelName === "BloodTemperatureExcursion") {
    createdExcursionIds.push(response.body.data._id);
  }

  return response;
}

async function createStorage(suffix) {
  const storage = await BloodStorage.create({
    storageCode: `PHASE125-${runId}-${suffix}`,
    storageName: `Test Blood Storage ${suffix}`,
    storageType: "BLOOD_BANK_REFRIGERATOR",
    supportedComponents: ["RED_CELLS"],
    location: "Integration Test Room",
    minimumTemperature: 2,
    maximumTemperature: 6,
    temperatureUnit: "CELSIUS",
    temperatureMonitoringIntervalMinutes: 15,
    equipmentStatus: "OPERATIONAL",
    active: true,
    createdBy: staffId,
  });

  createdStorageIds.push(storage._id);

  return storage;
}

test("Blood Storage Temperature Monitoring Integration", async (t) => {
  await t.test("records a normal temperature reading", async () => {
    const storage = await createStorage("NORMAL");

    const response = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 4 })
    );

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.temperatureLog.condition, "NORMAL");
    assert.equal(response.body.data.excursion, null);

    const saved = await BloodStorage.findById(storage._id);

    assert.equal(saved.currentTemperature, 4);
    assert.equal(saved.equipmentStatus, "OPERATIONAL");
    assert.ok(saved.lastTemperatureCheck);
  });

  await t.test("detects an above-limit temperature excursion", async () => {
    const storage = await createStorage("HIGH");

    const response = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 8 })
    );

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.temperatureLog.condition, "EXCURSION");
    assert.equal(response.body.data.excursion.excursionType, "ABOVE_LIMIT");
    assert.equal(response.body.data.excursion.status, "OPEN");

    const saved = await BloodStorage.findById(storage._id);

    assert.equal(saved.equipmentStatus, "WARNING");
  });

  await t.test("detects a below-limit temperature excursion", async () => {
    const storage = await createStorage("LOW");

    const response = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 1 })
    );

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.data.excursion.excursionType, "BELOW_LIMIT");
    assert.equal(response.body.data.excursion.status, "OPEN");
  });

  await t.test("normal reading does not automatically clear an earlier warning", async () => {
    const storage = await createStorage("WARNING");

    const excursionResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 8 })
    );

    const excursion = excursionResponse.body.data.excursion;

    const normalResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 4 })
    );

    assert.equal(normalResponse.body.data.temperatureLog.condition, "NORMAL");

    const saved = await BloodStorage.findById(storage._id);
    const savedExcursion = await BloodTemperatureExcursion.findById(excursion._id);

    assert.equal(saved.equipmentStatus, "WARNING");
    assert.equal(savedExcursion.status, "OPEN");
  });

  await t.test("resolves an excursion after temperature returns within limits", async () => {
    const storage = await createStorage("RESOLVE");

    const excursionResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 8 })
    );

    const excursion = excursionResponse.body.data.excursion;

    await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 4 })
    );

    const response = await callController(
      resolveBloodTemperatureExcursion,
      {
        params: { id: excursion._id.toString() },
        user: { userId: staffId },
        body: {
          investigationRemarks: "Equipment inspected and temperature stabilized.",
          correctiveAction: "Cooling system inspected and corrective maintenance recorded.",
        },
      }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.status, "RESOLVED");

    const saved = await BloodStorage.findById(storage._id);

    assert.equal(saved.equipmentStatus, "OPERATIONAL");
  });

  await t.test("rejects resolution while latest temperature remains outside limits", async () => {
    const storage = await createStorage("BLOCK-RESOLVE");

    const excursionResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 9 })
    );

    const excursion = excursionResponse.body.data.excursion;

    const response = await callController(
      resolveBloodTemperatureExcursion,
      {
        params: { id: excursion._id.toString() },
        user: { userId: staffId },
        body: {
          investigationRemarks: "Investigation performed.",
          correctiveAction: "Equipment inspection recorded.",
        },
      }
    );

    assert.equal(response.statusCode, 409);

    const savedExcursion = await BloodTemperatureExcursion.findById(excursion._id);

    assert.equal(savedExcursion.status, "OPEN");
  });

  await t.test("does not restore equipment while another excursion remains unresolved", async () => {
    const storage = await createStorage("MULTIPLE");

    const firstResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 8 })
    );

    const secondResponse = await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 9 })
    );

    const firstExcursion = firstResponse.body.data.excursion;
    const secondExcursion = secondResponse.body.data.excursion;

    await callController(
      recordBloodTemperature,
      createRequest(storage._id, { temperature: 4 })
    );

    const firstResolution = await callController(
      resolveBloodTemperatureExcursion,
      {
        params: { id: firstExcursion._id.toString() },
        user: { userId: staffId },
        body: {
          investigationRemarks: "First investigation completed.",
          correctiveAction: "Corrective action recorded.",
        },
      }
    );

    assert.equal(firstResolution.statusCode, 200);

    let saved = await BloodStorage.findById(storage._id);
    assert.equal(saved.equipmentStatus, "WARNING");

    const secondResolution = await callController(
      resolveBloodTemperatureExcursion,
      {
        params: { id: secondExcursion._id.toString() },
        user: { userId: staffId },
        body: {
          investigationRemarks: "Second investigation completed.",
          correctiveAction: "Additional corrective action recorded.",
        },
      }
    );

    assert.equal(secondResolution.statusCode, 200);

    saved = await BloodStorage.findById(storage._id);
    assert.equal(saved.equipmentStatus, "OPERATIONAL");
  });
});