
require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodSupply = require("../src/models/BloodSupply");
const BloodReception = require("../src/models/BloodReception");
const BloodUnit = require("../src/models/BloodUnit");
require("../src/models/ExternalBloodCentre");
require("../src/models/User");
const {
  receiveBloodSupply,
} = require("../src/controllers/bloodReception.controller");

const TEST_DB = "meroasha_blood_reception_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const staffId = new mongoose.Types.ObjectId();
const centreId = new mongoose.Types.ObjectId();
const createdSupplyIds = [];

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  const uri = new URL(process.env.MONGODB_URI);

  if (!["127.0.0.1", "localhost", "::1"].includes(uri.hostname)) {
    throw new Error("Reception integration tests require local MongoDB");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  await Promise.all([
    BloodSupply.createIndexes(),
    BloodReception.createIndexes(),
    BloodUnit.createIndexes(),
  ]);
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    if (createdSupplyIds.length > 0) {
      await Promise.all([
        BloodReception.deleteMany({
          bloodSupply: { $in: createdSupplyIds },
        }),
        BloodUnit.deleteMany({
          bloodSupply: { $in: createdSupplyIds },
        }),
        BloodSupply.deleteMany({
          _id: { $in: createdSupplyIds },
        }),
      ]);
    }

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

async function createSupply(suffix, unitsDispatched = 2) {
  const supply = await BloodSupply.create({
    supplyId: `REC-TEST-${runId}-${suffix}`,
    externalBloodCentre: centreId,
    supplierReference: `REF-${suffix}`,
    items: [
      {
        bloodGroup: "A+",
        componentType: "RED_CELLS",
        unitsOrdered: unitsDispatched,
        unitsDispatched,
        unitsReceived: 0,
      },
    ],
    orderDate: new Date(),
    expectedDeliveryDate: new Date(
      Date.now() + 10 * 24 * 60 * 60 * 1000
    ),
    dispatchedAt: new Date(),
    transportReference: `TRANS-${suffix}`,
    status: "DISPATCHED",
    createdBy: staffId,
  });

  createdSupplyIds.push(supply._id);

  return supply;
}

function createUnit(suffix) {
  return {
    unitNumber: `UNIT-${runId}-${suffix}`,
    collectionDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    volume: 450,
    labelVerified: true,
    sourceDocumentsVerified: true,
    screeningReportReference: `REPORT-${suffix}`,
  };
}

async function callReception(supply, items) {
  const response = createResponse();

  await receiveBloodSupply(
    {
      params: { id: supply._id.toString() },
      body: {
        items,
        transportTemperature: 4,
        temperatureUnit: "CELSIUS",
        temperatureCondition: "ACCEPTABLE",
        sealCondition: "INTACT",
        documentsVerified: true,
        documentReference: `DOC-${runId}`,
        remarks: "Integration test reception",
      },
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

  return response;
}

function createReceptionItem(supply, unitsReceived, unitsRejected = 0, units = []) {
  return {
    supplyItemId: supply.items[0]._id.toString(),
    unitsReceived,
    unitsRejected,
    units,
  };
}

test("successful reception creates quarantined blood units", async () => {
  const supply = await createSupply("SUCCESS", 2);

  const response = await callReception(
    supply,
    [
      createReceptionItem(supply, 2, 0, [
        createUnit("SUCCESS-1"),
        createUnit("SUCCESS-2"),
      ]),
    ]
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);

  const reception = await BloodReception.findOne({
    bloodSupply: supply._id,
  });

  assert.ok(reception);
  assert.equal(reception.status, "QUARANTINED");
  assert.equal(reception.items[0].unitsReceived, 2);

  const units = await BloodUnit.find({
    bloodReception: reception._id,
  });

  assert.equal(units.length, 2);

  for (const unit of units) {
    assert.equal(unit.status, "QUARANTINED");
    assert.equal(unit.verificationStatus, "PENDING");
    assert.equal(unit.bloodGroup, "A+");
    assert.equal(unit.componentType, "RED_CELLS");
  }

  const savedSupply = await BloodSupply.findById(supply._id);

  assert.equal(savedSupply.items[0].unitsReceived, 2);
  assert.equal(savedSupply.status, "RECEIVED");
});

test("partial delivery updates supply without marking it fully received", async () => {
  const supply = await createSupply("PARTIAL", 4);

  const response = await callReception(
    supply,
    [
      createReceptionItem(supply, 2, 0, [
        createUnit("PARTIAL-1"),
        createUnit("PARTIAL-2"),
      ]),
    ]
  );

  assert.equal(response.statusCode, 201);

  const savedSupply = await BloodSupply.findById(supply._id);

  assert.equal(savedSupply.items[0].unitsReceived, 2);
  assert.equal(savedSupply.status, "PARTIALLY_RECEIVED");

  const units = await BloodUnit.find({
    bloodSupply: supply._id,
  });

  assert.equal(units.length, 2);
});

test("rejected quantities are accounted for without creating blood units", async () => {
  const supply = await createSupply("REJECTED", 3);

  const response = await callReception(
    supply,
    [
      createReceptionItem(supply, 2, 1, [
        createUnit("REJECTED-1"),
        createUnit("REJECTED-2"),
      ]),
    ]
  );

  assert.equal(response.statusCode, 201);

  const savedSupply = await BloodSupply.findById(supply._id);

  assert.equal(savedSupply.items[0].unitsReceived, 2);
  assert.equal(savedSupply.status, "RECEIVED");

  const reception = await BloodReception.findOne({
    bloodSupply: supply._id,
  });

  assert.equal(reception.items[0].unitsRejected, 1);

  const units = await BloodUnit.find({
    bloodSupply: supply._id,
  });

  assert.equal(units.length, 2);
});

test("prevents receiving more units than dispatched", async () => {
  const supply = await createSupply("OVERRECEIVE", 2);

  const response = await callReception(
    supply,
    [
      createReceptionItem(supply, 3, 0, [
        createUnit("OVERRECEIVE-1"),
        createUnit("OVERRECEIVE-2"),
        createUnit("OVERRECEIVE-3"),
      ]),
    ]
  );

  assert.equal(response.statusCode, 409);

  const receptionCount = await BloodReception.countDocuments({
    bloodSupply: supply._id,
  });

  const unitCount = await BloodUnit.countDocuments({
    bloodSupply: supply._id,
  });

  assert.equal(receptionCount, 0);
  assert.equal(unitCount, 0);

  const savedSupply = await BloodSupply.findById(supply._id);

  assert.equal(savedSupply.items[0].unitsReceived, 0);
  assert.equal(savedSupply.status, "DISPATCHED");
});

test("duplicate unit numbers are rejected", async () => {
  const supply = await createSupply("DUPLICATE", 2);

  const duplicateUnit = createUnit("DUPLICATE");

  const response = await callReception(
    supply,
    [
      createReceptionItem(supply, 2, 0, [
        duplicateUnit,
        duplicateUnit,
      ]),
    ]
  );

  assert.equal(response.statusCode, 400);

  const receptionCount = await BloodReception.countDocuments({
    bloodSupply: supply._id,
  });

  assert.equal(receptionCount, 0);
});

test("unit creation failure rolls back reception and supply updates", async () => {
  const supply = await createSupply("ROLLBACK", 2);

  const originalInsertMany = BloodUnit.insertMany;

  try {
    BloodUnit.insertMany = async () => {
      throw new Error("Simulated blood unit creation failure");
    };

    const response = await callReception(
      supply,
      [
        createReceptionItem(supply, 2, 0, [
          createUnit("ROLLBACK-1"),
          createUnit("ROLLBACK-2"),
        ]),
      ]
    );

    assert.equal(response.statusCode, 500);
    assert.equal(response.body.success, false);
  } finally {
    BloodUnit.insertMany = originalInsertMany;
  }

  const receptionCount = await BloodReception.countDocuments({
    bloodSupply: supply._id,
  });

  const unitCount = await BloodUnit.countDocuments({
    bloodSupply: supply._id,
  });

  const savedSupply = await BloodSupply.findById(supply._id);

  assert.equal(receptionCount, 0);
  assert.equal(unitCount, 0);
  assert.equal(savedSupply.items[0].unitsReceived, 0);
  assert.equal(savedSupply.status, "DISPATCHED");
});
