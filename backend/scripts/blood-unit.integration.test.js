require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodUnit = require("../src/models/BloodUnit");

const {
  verifyBloodUnit,
  releaseBloodUnit,
} = require("../src/controllers/bloodUnit.controller");

const TEST_DB = "meroasha_blood_unit_phase124_test";
const runId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const technicianId = new mongoose.Types.ObjectId();
const pathologistId = new mongoose.Types.ObjectId();

const createdUnitIds = [];

before(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  const uri = new URL(process.env.MONGODB_URI);

  if (!["127.0.0.1", "localhost", "::1"].includes(uri.hostname)) {
    throw new Error("Blood Unit integration tests require local MongoDB");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  await BloodUnit.createIndexes();
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    await BloodUnit.deleteMany({
      _id: { $in: createdUnitIds },
    });

    await mongoose.disconnect();
  }
});

function createRequest(unitId, userId, body = {}) {
  return {
    params: { id: unitId.toString() },
    user: { userId },
    body,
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

  return response;
}

async function createBloodUnit(suffix, overrides = {}) {
  const unit = await BloodUnit.create({
    unitNumber: `PHASE124-${runId}-${suffix}`,
    bloodReception: new mongoose.Types.ObjectId(),
    bloodSupply: new mongoose.Types.ObjectId(),
    externalBloodCentre: new mongoose.Types.ObjectId(),
    bloodGroup: "A+",
    componentType: "RED_CELLS",
    collectionDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    storageLocation: "TEST-STORAGE",
    labelVerified: true,
    sourceDocumentsVerified: true,
    screeningReportReference: `REPORT-${suffix}`,
    status: "QUARANTINED",
    verificationStatus: "PENDING",
    createdBy: technicianId,
    ...overrides,
  });

  createdUnitIds.push(unit._id);

  return unit;
}

test("Blood Unit verification and authorized release integration", async (t) => {
  await t.test("successfully records laboratory verification", async () => {
    const unit = await createBloodUnit("VERIFY");

    const response = await callController(
      verifyBloodUnit,
      createRequest(unit._id, technicianId, {
        verificationStatus: "VERIFIED",
        verificationRemarks: "Laboratory findings recorded for review.",
      })
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.verificationStatus, "VERIFIED");
    assert.equal(response.body.data.status, "UNDER_REVIEW");

    const saved = await BloodUnit.findById(unit._id);

    assert.equal(saved.verifiedBy.toString(), technicianId.toString());
    assert.ok(saved.verifiedAt);
  });

  await t.test("failed verification rejects the unit", async () => {
    const unit = await createBloodUnit("FAILED");

    const response = await callController(
      verifyBloodUnit,
      createRequest(unit._id, technicianId, {
        verificationStatus: "FAILED",
        verificationRemarks: "Verification failed; unit rejected.",
      })
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.status, "REJECTED");
    assert.equal(response.body.data.verificationStatus, "FAILED");
  });

  await t.test("rejects release of an unverified unit", async () => {
    const unit = await createBloodUnit("UNVERIFIED");

    const response = await callController(
      releaseBloodUnit,
      createRequest(unit._id, pathologistId, {
        releaseRemarks: "Review completed.",
      })
    );

    assert.equal(response.statusCode, 409);

    const saved = await BloodUnit.findById(unit._id);
    assert.equal(saved.status, "QUARANTINED");
  });

  await t.test("rejects release when source documents are missing", async () => {
    const unit = await createBloodUnit("MISSING-DOCS", {
      status: "UNDER_REVIEW",
      verificationStatus: "VERIFIED",
      sourceDocumentsVerified: false,
    });

    const response = await callController(
      releaseBloodUnit,
      createRequest(unit._id, pathologistId, {
        releaseRemarks: "Attempted release review.",
      })
    );

    assert.equal(response.statusCode, 409);

    const saved = await BloodUnit.findById(unit._id);
    assert.equal(saved.status, "UNDER_REVIEW");
  });

  await t.test("successfully releases an authorized verified unit", async () => {
    const unit = await createBloodUnit("RELEASE", {
      status: "UNDER_REVIEW",
      verificationStatus: "VERIFIED",
    });

    const response = await callController(
      releaseBloodUnit,
      createRequest(unit._id, pathologistId, {
        releaseRemarks: "Professional review completed and release authorized.",
      })
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "AVAILABLE");

    const saved = await BloodUnit.findById(unit._id);

    assert.equal(saved.releasedBy.toString(), pathologistId.toString());
    assert.ok(saved.releasedAt);
    assert.equal(
      saved.releaseRemarks,
      "Professional review completed and release authorized."
    );
  });

  await t.test("prevents releasing the same unit twice", async () => {
    const unit = await createBloodUnit("DOUBLE-RELEASE", {
      status: "UNDER_REVIEW",
      verificationStatus: "VERIFIED",
    });

    const first = await callController(
      releaseBloodUnit,
      createRequest(unit._id, pathologistId, {
        releaseRemarks: "First authorization.",
      })
    );

    const second = await callController(
      releaseBloodUnit,
      createRequest(unit._id, pathologistId, {
        releaseRemarks: "Second authorization.",
      })
    );

    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 409);
  });
});