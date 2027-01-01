require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodUnit = require("../src/models/BloodUnit");
const BloodStorage = require("../src/models/BloodStorage");
const BloodStorageMovement = require("../src/models/BloodStorageMovement");

const {
  assignBloodUnitStorage,
  transferBloodUnitStorage,
} = require("../src/controllers/bloodUnit.controller");

const TEST_DB = "meroasha_blood_storage_movement_phase125_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const staffId = new mongoose.Types.ObjectId();

const createdUnitIds = [];
const createdStorageIds = [];
const createdMovementIds = [];

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  const uri = new URL(process.env.MONGODB_URI);

  if (!["127.0.0.1", "localhost", "::1"].includes(uri.hostname)) {
    throw new Error("Storage movement tests require local MongoDB");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  await BloodUnit.createIndexes();
  await BloodStorage.createIndexes();
  await BloodStorageMovement.createIndexes();
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await BloodStorageMovement.deleteMany({
      _id: { $in: createdMovementIds },
    });

    await BloodUnit.deleteMany({
      _id: { $in: createdUnitIds },
    });

    await BloodStorage.deleteMany({
      _id: { $in: createdStorageIds },
    });

    await mongoose.disconnect();
  }
});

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

async function callController(controller, unitId, body) {
  const response = createResponse();

  await controller(
    {
      params: { id: unitId.toString() },
      body,
      user: { userId: staffId },
    },
    response,
    (error) => {
      response.status(error.statusCode || 500).json({
        success: false,
        message: error.message,
      });
    }
  );

  if (response.body?.data?.movement?._id) {
    createdMovementIds.push(response.body.data.movement._id);
  }

  return response;
}

async function createStorage(suffix) {
  const storage = await BloodStorage.create({
    storageCode: `MOVE-${runId}-${suffix}`,
    storageName: `Movement Test Storage ${suffix}`,
    storageType: "BLOOD_BANK_REFRIGERATOR",
    supportedComponents: ["RED_CELLS"],
    location: `Test Location ${suffix}`,
    minimumTemperature: 2,
    maximumTemperature: 6,
    temperatureUnit: "CELSIUS",
    currentTemperature: 4,
    lastTemperatureCheck: new Date(),
    temperatureMonitoringIntervalMinutes: 15,
    equipmentStatus: "OPERATIONAL",
    active: true,
    createdBy: staffId,
  });

  createdStorageIds.push(storage._id);

  return storage;
}

async function createAvailableUnit(suffix) {
  const unit = await BloodUnit.create({
    unitNumber: `MOVE-${runId}-${suffix}`,
    bloodReception: new mongoose.Types.ObjectId(),
    bloodSupply: new mongoose.Types.ObjectId(),
    externalBloodCentre: new mongoose.Types.ObjectId(),
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    collectionDate: new Date(Date.now() - 2 * 86400000),
    expiryDate: new Date(Date.now() + 30 * 86400000),
    status: "AVAILABLE",
    verificationStatus: "VERIFIED",
    labelVerified: true,
    sourceDocumentsVerified: true,
    screeningReportReference: `REPORT-${suffix}`,
    createdBy: staffId,
  });

  createdUnitIds.push(unit._id);

  return unit;
}

test("Blood Unit Storage Movement Integration", async (t) => {
  await t.test("assigns an available unit to storage", async () => {
    const unit = await createAvailableUnit("ASSIGN");
    const storage = await createStorage("ASSIGN");

    const response = await callController(
      assignBloodUnitStorage,
      unit._id,
      {
        storageId: storage._id.toString(),
        movementRemarks: "Initial storage assignment.",
      }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);

    const savedUnit = await BloodUnit.findById(unit._id);

    assert.equal(savedUnit.storage.toString(), storage._id.toString());
    assert.equal(savedUnit.storageLocation, storage.location);

    const movement = await BloodStorageMovement.findOne({
      bloodUnit: unit._id,
    });

    assert.ok(movement);
    assert.equal(movement.movementType, "ASSIGNMENT");
    assert.equal(movement.fromStorage, null);
    assert.equal(movement.toStorage.toString(), storage._id.toString());
  });

  await t.test("prevents duplicate storage assignment", async () => {
    const unit = await createAvailableUnit("DUPLICATE");
    const storage = await createStorage("DUPLICATE");

    const first = await callController(
      assignBloodUnitStorage,
      unit._id,
      {
        storageId: storage._id.toString(),
        movementRemarks: "Initial assignment.",
      }
    );

    const second = await callController(
      assignBloodUnitStorage,
      unit._id,
      {
        storageId: storage._id.toString(),
        movementRemarks: "Duplicate assignment attempt.",
      }
    );

    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 409);

    const movements = await BloodStorageMovement.countDocuments({
      bloodUnit: unit._id,
    });

    assert.equal(movements, 1);
  });

  await t.test("transfers a unit and preserves movement history", async () => {
    const unit = await createAvailableUnit("TRANSFER");
    const firstStorage = await createStorage("TRANSFER-A");
    const secondStorage = await createStorage("TRANSFER-B");

    const assignment = await callController(
      assignBloodUnitStorage,
      unit._id,
      {
        storageId: firstStorage._id.toString(),
        movementRemarks: "Initial assignment.",
      }
    );

    assert.equal(assignment.statusCode, 200);

    const transfer = await callController(
      transferBloodUnitStorage,
      unit._id,
      {
        storageId: secondStorage._id.toString(),
        movementRemarks: "Transfer to another operational storage unit.",
      }
    );

    assert.equal(transfer.statusCode, 200);

    const savedUnit = await BloodUnit.findById(unit._id);

    assert.equal(savedUnit.storage.toString(), secondStorage._id.toString());
    assert.equal(savedUnit.storageLocation, secondStorage.location);

    const movements = await BloodStorageMovement.find({
      bloodUnit: unit._id,
    }).sort({ movedAt: 1 });

    assert.equal(movements.length, 2);

    assert.equal(movements[0].movementType, "ASSIGNMENT");
    assert.equal(movements[1].movementType, "TRANSFER");

    assert.equal(
      movements[1].fromStorage.toString(),
      firstStorage._id.toString()
    );

    assert.equal(
      movements[1].toStorage.toString(),
      secondStorage._id.toString()
    );
  });

  await t.test("rejects assignment to non-operational equipment", async () => {
    const unit = await createAvailableUnit("WARNING");
    const storage = await createStorage("WARNING");

    storage.equipmentStatus = "WARNING";
    await storage.save();

    const response = await callController(
      assignBloodUnitStorage,
      unit._id,
      {
        storageId: storage._id.toString(),
        movementRemarks: "Attempted assignment to warning equipment.",
      }
    );

    assert.equal(response.statusCode, 409);

    const savedUnit = await BloodUnit.findById(unit._id);

    assert.equal(savedUnit.storage, null);

    const movements = await BloodStorageMovement.countDocuments({
      bloodUnit: unit._id,
    });

    assert.equal(movements, 0);
  });

  await t.test(
    "rejects assignment when storage does not support the blood component",
    async () => {
      const unit = await createAvailableUnit("INCOMPATIBLE");
      const storage = await createStorage("INCOMPATIBLE");

      storage.supportedComponents = ["PLASMA"];
      await storage.save();

      const response = await callController(
        assignBloodUnitStorage,
        unit._id,
        {
          storageId: storage._id.toString(),
          movementRemarks: "Testing incompatible component rejection.",
        }
      );

      assert.equal(response.statusCode, 409);
      assert.equal(response.body.success, false);

      const savedUnit = await BloodUnit.findById(unit._id);
      assert.equal(savedUnit.storage, null);

      const movementCount = await BloodStorageMovement.countDocuments({
        bloodUnit: unit._id,
      });

      assert.equal(movementCount, 0);
    }
  );

  await t.test(
    "rejects assignment when temperature reading is missing",
    async () => {
      const unit = await createAvailableUnit("NO-TEMP");
      const storage = await createStorage("NO-TEMP");

      storage.currentTemperature = null;
      storage.lastTemperatureCheck = null;
      await storage.save();

      const response = await callController(
        assignBloodUnitStorage,
        unit._id,
        {
          storageId: storage._id.toString(),
          movementRemarks: "Testing missing temperature reading.",
        }
      );

      assert.equal(response.statusCode, 409);
      assert.equal(response.body.success, false);

      const savedUnit = await BloodUnit.findById(unit._id);
      assert.equal(savedUnit.storage, null);

      const movementCount = await BloodStorageMovement.countDocuments({
        bloodUnit: unit._id,
      });

      assert.equal(movementCount, 0);
    }
  );

  await t.test(
    "rejects assignment when temperature reading is outdated",
    async () => {
      const unit = await createAvailableUnit("STALE-TEMP");
      const storage = await createStorage("STALE-TEMP");

      storage.lastTemperatureCheck = new Date(Date.now() - 60 * 60 * 1000);
      storage.temperatureMonitoringIntervalMinutes = 15;
      await storage.save();

      const response = await callController(
        assignBloodUnitStorage,
        unit._id,
        {
          storageId: storage._id.toString(),
          movementRemarks: "Testing outdated temperature reading.",
        }
      );

      assert.equal(response.statusCode, 409);
      assert.equal(response.body.success, false);

      const savedUnit = await BloodUnit.findById(unit._id);
      assert.equal(savedUnit.storage, null);

      const movementCount = await BloodStorageMovement.countDocuments({
        bloodUnit: unit._id,
      });

      assert.equal(movementCount, 0);
    }
  );

  await t.test(
    "rejects assignment when current temperature is outside configured limits",
    async () => {
      const unit = await createAvailableUnit("OUT-OF-RANGE");
      const storage = await createStorage("OUT-OF-RANGE");

      storage.currentTemperature = 10;
      storage.lastTemperatureCheck = new Date();
      await storage.save();

      const response = await callController(
        assignBloodUnitStorage,
        unit._id,
        {
          storageId: storage._id.toString(),
          movementRemarks: "Testing out-of-range temperature.",
        }
      );

      assert.equal(response.statusCode, 409);
      assert.equal(response.body.success, false);

      const savedUnit = await BloodUnit.findById(unit._id);
      assert.equal(savedUnit.storage, null);

      const movementCount = await BloodStorageMovement.countDocuments({
        bloodUnit: unit._id,
      });

      assert.equal(movementCount, 0);
    }
  );
});