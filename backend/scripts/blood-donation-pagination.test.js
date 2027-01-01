const test = require("node:test");
const assert = require("node:assert/strict");

const BloodDonation = require("../src/models/BloodDonation");
const {
  getBloodDonations,
} = require("../src/controllers/bloodDonation.controller");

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
  };

  const query = {
    populate() {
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

test("Blood Donations pagination returns correct metadata", async (t) => {
  const originalFind = BloodDonation.find;
  const originalCount = BloodDonation.countDocuments;

  t.after(() => {
    BloodDonation.find = originalFind;
    BloodDonation.countDocuments = originalCount;
  });

  const records = [{ _id: "donation-1" }];
  const { query, calls } = makeQuery(records);

  BloodDonation.find = () => query;
  BloodDonation.countDocuments = async () => 21;

  const response = makeResponse();

  await getBloodDonations(
    { query: { page: "2", limit: "10" } },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.count, 1);
  assert.equal(response.body.total, 21);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.limit, 10);
  assert.equal(response.body.totalPages, 3);
  assert.deepEqual(response.body.donations, records);
  assert.equal(calls.skip, 10);
  assert.equal(calls.limit, 10);
});

test("Blood Donations reject invalid pagination", async () => {
  const response = makeResponse();

  await getBloodDonations(
    { query: { page: "0", limit: "10" } },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Blood Donations preserve unpaginated behavior", async (t) => {
  const originalFind = BloodDonation.find;
  const originalCount = BloodDonation.countDocuments;

  t.after(() => {
    BloodDonation.find = originalFind;
    BloodDonation.countDocuments = originalCount;
  });

  const records = [{ _id: "donation-1" }];
  const { query, calls } = makeQuery(records);

  BloodDonation.find = () => query;
  BloodDonation.countDocuments = async () => 1;

  const response = makeResponse();

  await getBloodDonations(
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
