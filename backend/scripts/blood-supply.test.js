
const test = require("node:test");
const assert = require("node:assert/strict");

const BloodSupply = require("../src/models/BloodSupply");
const ExternalBloodCentre = require("../src/models/ExternalBloodCentre");
const controller = require("../src/controllers/bloodSupply.controller");
const supplyRouter = require("../src/routes/bloodSupply.routes");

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

test("Blood Supply Management", async (t) => {
  await t.test("rejects missing required supply details", async () => {
    const response = makeResponse();

    await controller.createBloodSupply(
      {
        body: {},
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects unverified external blood centre", async (t) => {
    const originalFindById = ExternalBloodCentre.findById;

    t.after(() => {
      ExternalBloodCentre.findById = originalFindById;
    });

    ExternalBloodCentre.findById = async () => ({
      active: true,
      verificationStatus: "PENDING",
      licenseValidUntil: new Date("2030-12-31"),
    });

    const response = makeResponse();

    await controller.createBloodSupply(
      {
        body: {
          externalBloodCentre: "centre-1",
          expectedDeliveryDate: "2030-12-31",
          items: [
            {
              bloodGroup: "A+",
              componentType: "RED_CELLS",
              unitsOrdered: 2,
            },
          ],
        },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects invalid delivery date", async () => {
    const response = makeResponse();

    await controller.createBloodSupply(
      {
        body: {
          externalBloodCentre: "centre-1",
          expectedDeliveryDate: "invalid-date",
          items: [
            {
              bloodGroup: "A+",
              componentType: "RED_CELLS",
              unitsOrdered: 2,
            },
          ],
        },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
  });

  await t.test("cancellation rejects invalid supply status", async (t) => {
    const originalFindById = BloodSupply.findById;

    t.after(() => {
      BloodSupply.findById = originalFindById;
    });

    BloodSupply.findById = async () => ({
      status: "DISPATCHED",
    });

    const response = makeResponse();

    await controller.cancelBloodSupply(
      {
        params: { id: "507f1f77bcf86cd799439011" },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 409);
  });

  await t.test("Blood Bank Staff can access supply routes", () => {
    const routeMiddleware = supplyRouter.stack
      .filter((layer) => !layer.route)
      .map((layer) => layer.handle);

    assert.equal(routeMiddleware.length, 2);
  });
});

test("successfully creates a supply order from a verified centre", async (t) => {
  const originalFindById = ExternalBloodCentre.findById;
  const originalCreate = BloodSupply.create;
  const originalSupplyFindById = BloodSupply.findById;

  t.after(() => {
    ExternalBloodCentre.findById = originalFindById;
    BloodSupply.create = originalCreate;
    BloodSupply.findById = originalSupplyFindById;
  });

  const centre = {
    _id: "507f1f77bcf86cd799439011",
    active: true,
    verificationStatus: "VERIFIED",
    licenseValidUntil: new Date("2030-12-31"),
  };

  let createdData;

  ExternalBloodCentre.findById = async () => centre;

  BloodSupply.create = async (data) => {
    createdData = data;
    return { _id: "507f1f77bcf86cd799439012" };
  };

  BloodSupply.findById = () => ({
    populate() {
      return this;
    },
    async then(resolve) {
      resolve({ _id: "507f1f77bcf86cd799439012", ...createdData });
    },
  });

  const response = makeResponse();

  await controller.createBloodSupply(
    {
      body: {
        externalBloodCentre: centre._id,
        supplierReference: "EXT-SUP-001",
        expectedDeliveryDate: "2030-12-31",
        items: [
          {
            bloodGroup: "A+",
            componentType: "RED_CELLS",
            unitsOrdered: 5,
          },
        ],
      },
      user: { userId: "admin-1" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(createdData.status, "ORDERED");
  assert.equal(createdData.createdBy, "admin-1");
  assert.equal(createdData.items.length, 1);
});

test("Blood Supply Dispatch", async (t) => {
  await t.test("successfully dispatches an ordered supply", async (t) => {
    const originalFindById = BloodSupply.findById;

    t.after(() => {
      BloodSupply.findById = originalFindById;
    });

    const supply = {
      status: "ORDERED",
      items: [
        { unitsOrdered: 5, unitsDispatched: 0 },
        { unitsOrdered: 3, unitsDispatched: 0 },
      ],
      async save() {
        return this;
      },
    };

    BloodSupply.findById = async () => supply;

    const response = makeResponse();

    await controller.dispatchBloodSupply(
      {
        params: { id: "507f1f77bcf86cd799439011" },
        body: { transportReference: "TRANS-001" },
        user: { userId: "staff-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 200);
    assert.equal(supply.status, "DISPATCHED");
    assert.equal(supply.items[0].unitsDispatched, 5);
    assert.equal(supply.items[1].unitsDispatched, 3);
    assert.equal(supply.transportReference, "TRANS-001");
    assert.equal(supply.updatedBy, "staff-1");
  });

  await t.test("rejects dispatch without transport reference", async () => {
    const response = makeResponse();

    await controller.dispatchBloodSupply(
      {
        params: { id: "507f1f77bcf86cd799439011" },
        body: {},
        user: { userId: "staff-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
  });

  await t.test("rejects dispatch when supply is not ordered", async (t) => {
    const originalFindById = BloodSupply.findById;

    t.after(() => {
      BloodSupply.findById = originalFindById;
    });

    BloodSupply.findById = async () => ({
      status: "DISPATCHED",
      items: [{ unitsOrdered: 5 }],
    });

    const response = makeResponse();

    await controller.dispatchBloodSupply(
      {
        params: { id: "507f1f77bcf86cd799439011" },
        body: { transportReference: "TRANS-002" },
        user: { userId: "staff-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 409);
  });
});
