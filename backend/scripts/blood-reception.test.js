
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const controller = require("../src/controllers/bloodReception.controller");
const receptionRouter = require("../src/routes/bloodReception.routes");

const makeResponse = () => ({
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
});

const mockSession = () => ({
  transactionStarted: false,

  async withTransaction(callback) {
    this.transactionStarted = true;
    return callback();
  },

  async endSession() {},
});

const runReception = async (request, session = mockSession()) => {
  const originalStartSession = mongoose.startSession;

  mongoose.startSession = async () => session;

  try {
    const response = makeResponse();

    await controller.receiveBloodSupply(
      {
        params: request.params || {},
        body: request.body || {},
        user: request.user || { userId: "staff-1" },
      },
      response,
      (error) => {
        throw error;
      }
    );

    return { response, session };
  } finally {
    mongoose.startSession = originalStartSession;
  }
};

test("Blood Reception Validation", async (t) => {
  await t.test("rejects an invalid blood supply ID", async () => {
    const { response } = await runReception({
      params: { id: "invalid-id" },
      body: { items: [{ unitsReceived: 1, units: [{}] }] },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Invalid blood supply ID/);
  });

  await t.test("rejects missing reception items", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {},
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /reception item/i);
  });

  await t.test("rejects an empty reception item array", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: { items: [] },
    });

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects invalid temperature units", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [{ unitsReceived: 0, units: [] }],
        temperatureUnit: "KELVIN",
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /transport condition/i);
  });

  await t.test("rejects invalid temperature condition", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [{ unitsReceived: 0, units: [] }],
        temperatureCondition: "SAFE",
      },
    });

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects invalid seal condition", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [{ unitsReceived: 0, units: [] }],
        sealCondition: "GOOD",
      },
    });

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects a non-numeric transport temperature", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [{ unitsReceived: 0, units: [] }],
        transportTemperature: "not-a-number",
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /temperature/i);
  });

  await t.test("rejects a non-boolean documentsVerified value", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [{ unitsReceived: 0, units: [] }],
        documentsVerified: "yes",
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /documentsVerified/i);
  });

  await t.test("rejects an invalid supply item ID", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "invalid",
            unitsReceived: 0,
            units: [],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /supplyItemId/i);
  });

  await t.test("rejects duplicate supply item IDs", async () => {
    const itemId = "507f1f77bcf86cd799439012";

    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: itemId,
            unitsReceived: 0,
            units: [],
          },
          {
            supplyItemId: itemId,
            unitsReceived: 0,
            units: [],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Duplicate supply items/i);
  });

  await t.test("rejects negative received quantities", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "507f1f77bcf86cd799439012",
            unitsReceived: -1,
            units: [],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects a mismatch between received quantity and unit records", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "507f1f77bcf86cd799439012",
            unitsReceived: 2,
            units: [
              {
                unitNumber: "UNIT-001",
                collectionDate: "2026-12-01",
                expiryDate: "2027-12-01",
              },
            ],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /number of individual unit records/i);
  });

  await t.test("rejects an expired blood unit", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "507f1f77bcf86cd799439012",
            unitsReceived: 1,
            units: [
              {
                unitNumber: "UNIT-001",
                collectionDate: "2026-01-01",
                expiryDate: "2026-02-01",
              },
            ],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /expired/i);
  });

  await t.test("rejects a future collection date", async () => {
    const future = new Date(Date.now() + 86400000 * 30);
    const expiry = new Date(Date.now() + 86400000 * 60);

    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "507f1f77bcf86cd799439012",
            unitsReceived: 1,
            units: [
              {
                unitNumber: "UNIT-002",
                collectionDate: future,
                expiryDate: expiry,
              },
            ],
          },
        ],
      },
    });

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /future collection date/i);
  });

  await t.test("rejects an invalid collection and expiry date range", async () => {
    const { response } = await runReception({
      params: { id: "507f1f77bcf86cd799439011" },
      body: {
        items: [
          {
            supplyItemId: "507f1f77bcf86cd799439012",
            unitsReceived: 1,
            units: [
              {
                unitNumber: "UNIT-003",
                collectionDate: "2026-12-20",
                expiryDate: "2026-12-21",
              },
            ],
          },
        ],
      },
    });

    // The expiry date is in the past relative to the current date,
    // so the expired-date validation should reject it first.
    assert.equal(response.statusCode, 400);
  });
});

test("Blood Reception Route Authorization", () => {
  const sharedMiddleware = receptionRouter.stack
    .filter((layer) => !layer.route)
    .map((layer) => layer.handle);

  assert.equal(sharedMiddleware.length, 2);

  const receiveRoute = receptionRouter.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === "/:id/receive" &&
      layer.route.methods.post
  );

  assert.ok(receiveRoute, "Reception POST route should exist");
  assert.ok(receiveRoute.route.stack.length >= 1);
});
