require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodDonation = require("../src/models/BloodDonation");
const BloodInventory = require("../src/models/BloodInventory");
const {
  acceptBloodDonation,
} = require("../src/controllers/bloodDonation.controller");

const TEST_DB = "meroasha_bloodbank_phase112_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const staffId = new mongoose.Types.ObjectId();
const createdDonationIds = [];
const createdInventoryIds = [];

let publicEvents = [];
let internalEvents = [];

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  const uri = new URL(process.env.MONGODB_URI);
  if (!["127.0.0.1", "localhost", "::1"].includes(uri.hostname)) {
    throw new Error("Blood Bank integration tests require local MongoDB");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  await Promise.all([
    BloodDonation.createIndexes(),
    BloodInventory.createIndexes(),
  ]);
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Promise.all([
      BloodDonation.deleteMany({ _id: { $in: createdDonationIds } }),
      BloodInventory.deleteMany({
        _id: { $in: createdInventoryIds },
      }),
    ]);
    await mongoose.disconnect();
  }
});

function createRequest(donationId) {
  return {
    params: { id: donationId.toString() },
    user: { userId: staffId },
    app: {
      get(name) {
        if (name === "bloodPublicIo") {
          return {
            emit(event, payload) {
              publicEvents.push({ event, payload });
            },
          };
        }

        if (name === "io") {
          return {
            to() {
              return this;
            },
            emit(event, payload) {
              internalEvents.push({ event, payload });
            },
          };
        }

        return null;
      },
    },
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

async function createDonation(suffix) {
  const donation = await BloodDonation.create({
    donationId: `PHASE112-${runId}-${suffix}`,
    donorName: "Integration Test Donor",
    donorPhone: "9999999999",
    donorBloodGroup: "A+",
    componentType: "RED_CELLS",
    unitsDonated: 2,
    expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    screeningStatus: "PASSED",
    donationStatus: "SCREENING",
    collectedBy: staffId,
  });

  createdDonationIds.push(donation._id);
  return donation;
}

async function callAcceptance(donation) {
  const existingInventory = await BloodInventory.findOne({
    bloodGroup: donation.donorBloodGroup,
    componentType: donation.componentType,
    expiryDate: donation.expiryDate,
    active: true,
  });

  const response = createResponse();

  await acceptBloodDonation(
    createRequest(donation._id),
    response,
    (error) => {
      response.status(error.statusCode || 500).json({
        success: false,
        message: error.message,
      });
    }
  );

  if (
    !existingInventory &&
    response.statusCode === 200 &&
    response.body?.inventory?._id
  ) {
    createdInventoryIds.push(response.body.inventory._id);
  }

  return response;
}

test("acceptance commits donation and inventory together", async () => {
  publicEvents = [];
  internalEvents = [];

  const donation = await createDonation("SUCCESS");
  const response = await callAcceptance(donation);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.donation.donationStatus, "ACCEPTED");

  const inventory = await BloodInventory.findOne({
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    expiryDate: donation.expiryDate,
    active: true,
  });

  assert.ok(inventory);
  assert.equal(inventory.unitsAvailable, 2);

  assert.equal(publicEvents.length, 1);
  assert.equal(internalEvents.length, 1);
});

test("repeated acceptance does not add inventory twice", async () => {
  publicEvents = [];
  internalEvents = [];

  const donation = await createDonation("REPEAT");

  const firstResponse = await callAcceptance(donation);
  assert.equal(firstResponse.statusCode, 200);

  const secondResponse = await callAcceptance(donation);
  assert.equal(secondResponse.statusCode, 409);

  const inventory = await BloodInventory.findOne({
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    expiryDate: donation.expiryDate,
    active: true,
  });

  assert.ok(inventory);
  assert.equal(inventory.unitsAvailable, 2);
  assert.equal(publicEvents.length, 1);
  assert.equal(internalEvents.length, 1);
});

test("inventory failure rolls back donation acceptance", async () => {
  publicEvents = [];
  internalEvents = [];

  const donation = await createDonation("ROLLBACK");
  const originalMethod = BloodInventory.findOneAndUpdate;

  try {
    BloodInventory.findOneAndUpdate = async () => {
      throw new Error("Simulated inventory failure");
    };

    const response = await callAcceptance(donation);

    assert.equal(response.statusCode, 500);
    assert.equal(response.body.success, false);
  } finally {
    BloodInventory.findOneAndUpdate = originalMethod;
  }

  const savedDonation = await BloodDonation.findById(donation._id);

  assert.equal(savedDonation.donationStatus, "SCREENING");
  assert.equal(publicEvents.length, 0);
  assert.equal(internalEvents.length, 0);
});

test("concurrent acceptance adds inventory only once", async () => {
  const donation = await createDonation("CONCURRENT");

  const inventoryBefore = await BloodInventory.findOne({
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    expiryDate: donation.expiryDate,
    active: true,
  });

  const unitsBefore = inventoryBefore
    ? inventoryBefore.unitsAvailable
    : 0;

  const publicEventsBefore = publicEvents.length;
  const internalEventsBefore = internalEvents.length;

  const responses = await Promise.all([
    callAcceptance(donation),
    callAcceptance(donation),
  ]);

  const statusCodes = responses
    .map((response) => response.statusCode)
    .sort((a, b) => a - b);

  assert.deepEqual(statusCodes, [200, 409]);

  const inventoryAfter = await BloodInventory.findOne({
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    expiryDate: donation.expiryDate,
    active: true,
  });

  assert.ok(inventoryAfter);
  assert.equal(
    inventoryAfter.unitsAvailable,
    unitsBefore + donation.unitsDonated
  );

  assert.equal(publicEvents.length, publicEventsBefore + 1);
  assert.equal(internalEvents.length, internalEventsBefore + 1);
});
