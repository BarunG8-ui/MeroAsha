require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodIssue = require("../src/models/BloodIssue");
const BloodRequest = require("../src/models/BloodRequest");
const BloodInventory = require("../src/models/BloodInventory");
require("../src/models/Patient");
require("../src/models/User");

const { issueBlood } = require("../src/controllers/bloodIssue.controller");

const TEST_DB = "meroasha_bloodbank_phase113_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const staffId = new mongoose.Types.ObjectId();

const createdRequestIds = [];
const createdInventoryIds = [];
const createdIssueIds = [];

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
    BloodIssue.createIndexes(),
    BloodRequest.createIndexes(),
    BloodInventory.createIndexes(),
  ]);
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await Promise.all([
      BloodIssue.deleteMany({ _id: { $in: createdIssueIds } }),
      BloodRequest.deleteMany({ _id: { $in: createdRequestIds } }),
      BloodInventory.deleteMany({ _id: { $in: createdInventoryIds } }),
    ]);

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

function createRequest(bloodRequestId, unitsToIssue) {
  return {
    body: {
      bloodRequestId: bloodRequestId.toString(),
      unitsToIssue,
      remarks: "Integration test",
    },

    user: {
      userId: staffId,
      role: "BLOOD_BANK_STAFF",
    },
  };
}

async function callIssue(bloodRequestId, unitsToIssue) {
  const response = createResponse();

  await issueBlood(
    createRequest(bloodRequestId, unitsToIssue),
    response,
    (error) => {
      response.status(error.statusCode || 500).json({
        success: false,
        message: error.message,
      });
    }
  );

  if (response.statusCode === 201 && response.body?.issue?._id) {
    createdIssueIds.push(response.body.issue._id);
  }

  return response;
}

async function createBloodRequest(suffix, unitsRequired) {
  const patientId = new mongoose.Types.ObjectId();

  const bloodRequest = await BloodRequest.create({
    requestId: `ISSUE-TEST-${runId}-${suffix}`,
    patientId,
    requestedBy: staffId,
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    unitsRequired,
    urgency: "NORMAL",
    reason: "Blood issue integration testing",
    status: "APPROVED",
  });

  createdRequestIds.push(bloodRequest._id);

  return bloodRequest;
}

async function createInventory(suffix, unitsAvailable, expiryDays) {
  const inventory = await BloodInventory.create({
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    unitsAvailable,
    minimumRequiredUnits: 1,
    expiryDate: new Date(
      Date.now() + expiryDays * 24 * 60 * 60 * 1000
    ),
    storageLocation: `Test Batch ${suffix}`,
    status: unitsAvailable <= 1 ? "LOW_STOCK" : "AVAILABLE",
    lastUpdatedBy: staffId,
    active: true,
  });

  createdInventoryIds.push(inventory._id);

  return inventory;
}

test("blood issue allocates earliest-expiring inventory first", async () => {
  const bloodRequest = await createBloodRequest("FEFO", 4);

  const laterBatch = await createInventory("LATER", 3, 60);
  const earlierBatch = await createInventory("EARLIER", 2, 30);

  const response = await callIssue(bloodRequest._id, 4);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);

  const issue = response.body.issue;

  assert.equal(issue.unitsIssued, 4);
  assert.equal(issue.allocations.length, 2);

  assert.equal(
    issue.allocations[0].inventoryId._id.toString(),
    earlierBatch._id.toString()
  );
  assert.equal(issue.allocations[0].unitsIssued, 2);

  assert.equal(
    issue.allocations[1].inventoryId._id.toString(),
    laterBatch._id.toString()
  );
  assert.equal(issue.allocations[1].unitsIssued, 2);

  const updatedEarlier = await BloodInventory.findById(
    earlierBatch._id
  );
  const updatedLater = await BloodInventory.findById(
    laterBatch._id
  );
  const updatedRequest = await BloodRequest.findById(
    bloodRequest._id
  );

  assert.equal(updatedEarlier.unitsAvailable, 0);
  assert.equal(updatedEarlier.active, false);
  assert.equal(updatedLater.unitsAvailable, 1);
  assert.equal(updatedRequest.status, "FULFILLED");
});

test("insufficient inventory rolls back all stock deductions", async () => {
  const bloodRequest = await createBloodRequest("INSUFFICIENT", 5);

  const inventory = await createInventory("LIMITED", 3, 45);

  const response = await callIssue(bloodRequest._id, 5);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
  assert.match(response.body.message, /insufficient blood inventory/i);

  const unchangedInventory = await BloodInventory.findById(
    inventory._id
  );

  const unchangedRequest = await BloodRequest.findById(
    bloodRequest._id
  );

  const issueCount = await BloodIssue.countDocuments({
    bloodRequestId: bloodRequest._id,
  });

  assert.equal(unchangedInventory.unitsAvailable, 3);
  assert.equal(unchangedInventory.active, true);
  assert.equal(unchangedRequest.status, "APPROVED");
  assert.equal(issueCount, 0);
});

test("issue rejects units exceeding the remaining request quantity", async () => {
  const bloodRequest = await createBloodRequest("OVERISSUE", 2);

  const inventory = await createInventory("OVERISSUE-STOCK", 5, 50);

  const response = await callIssue(bloodRequest._id, 3);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
  assert.match(response.body.message, /only 2 unit/i);

  const unchangedInventory = await BloodInventory.findById(
    inventory._id
  );

  const unchangedRequest = await BloodRequest.findById(
    bloodRequest._id
  );

  const issueCount = await BloodIssue.countDocuments({
    bloodRequestId: bloodRequest._id,
  });

  assert.equal(unchangedInventory.unitsAvailable, 5);
  assert.equal(unchangedRequest.status, "APPROVED");
  assert.equal(issueCount, 0);
});

test("concurrent issue requests cannot over-fulfill the same request", async () => {
  const bloodRequest = await createBloodRequest("CONCURRENT", 2);

  const inventory = await createInventory("CONCURRENT-STOCK", 5, 1);

  const responses = await Promise.all([
    callIssue(bloodRequest._id, 2),
    callIssue(bloodRequest._id, 2),
  ]);

  const successfulResponses = responses.filter(
    (response) => response.statusCode === 201
  );

  const failedResponses = responses.filter(
    (response) => response.statusCode !== 201
  );

  assert.equal(successfulResponses.length, 1);
  assert.equal(failedResponses.length, 1);

  const updatedInventory = await BloodInventory.findById(
    inventory._id
  );

  const updatedRequest = await BloodRequest.findById(
    bloodRequest._id
  );

  const issuedRecords = await BloodIssue.find({
    bloodRequestId: bloodRequest._id,
    status: "ISSUED",
  });

  const totalIssued = issuedRecords.reduce(
    (total, issue) => total + issue.unitsIssued,
    0
  );

  assert.equal(totalIssued, 2);
  assert.equal(updatedInventory.unitsAvailable, 3);
  assert.equal(updatedRequest.status, "FULFILLED");
  assert.equal(issuedRecords.length, 1);
});
