const test = require("node:test");
const assert = require("node:assert/strict");

const BloodInventory = require("../src/models/BloodInventory");
const {
  getBloodInventory,
} = require("../src/controllers/bloodInventory.controller");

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

const makeQuery = (records) => {
  const calls = {
    skip: null,
    limit: null,
    sort: null,
    populate: null,
  };

  const query = {
    populate(field) {
      calls.populate = field;
      return this;
    },
    sort(value) {
      calls.sort = value;
      return this;
    },
    skip(value) {
      calls.skip = value;
      return this;
    },
    limit(value) {
      calls.limit = value;
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(records).then(resolve, reject);
    },
  };

  return { query, calls };
};

test("Blood Inventory pagination returns correct metadata", async (t) => {
  const originalFind = BloodInventory.find;
  const originalCount = BloodInventory.countDocuments;

  t.after(() => {
    BloodInventory.find = originalFind;
    BloodInventory.countDocuments = originalCount;
  });

  const records = [{ _id: "inventory-1" }, { _id: "inventory-2" }];
  const { query, calls } = makeQuery(records);

  BloodInventory.find = () => query;
  BloodInventory.countDocuments = async () => 25;

  const response = makeResponse();

  await getBloodInventory(
    {
      query: { page: "2", limit: "10" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.count, 2);
  assert.equal(response.body.total, 25);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.limit, 10);
  assert.equal(response.body.totalPages, 3);
  assert.deepEqual(response.body.inventory, records);
  assert.equal(calls.skip, 10);
  assert.equal(calls.limit, 10);
});

test("Blood Inventory rejects invalid pagination", async () => {
  const response = makeResponse();

  await getBloodInventory(
    {
      query: { page: "0", limit: "10" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Blood Inventory preserves unpaginated behavior", async (t) => {
  const originalFind = BloodInventory.find;
  const originalCount = BloodInventory.countDocuments;

  t.after(() => {
    BloodInventory.find = originalFind;
    BloodInventory.countDocuments = originalCount;
  });

  const records = [{ _id: "inventory-1" }];
  const { query, calls } = makeQuery(records);

  BloodInventory.find = () => query;
  BloodInventory.countDocuments = async () => 1;

  const response = makeResponse();

  await getBloodInventory(
    { query: {} },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.total, 1);
  assert.equal(response.body.page, undefined);
  assert.equal(calls.skip, null);
  assert.equal(calls.limit, null);
});
