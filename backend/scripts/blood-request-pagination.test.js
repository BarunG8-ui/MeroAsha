const test = require("node:test");
const assert = require("node:assert/strict");

const BloodRequest = require("../src/models/BloodRequest");
const {
  getBloodRequests,
  getMyBloodRequests,
} = require("../src/controllers/bloodRequest.controller");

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
  const calls = { skip: null, limit: null, sort: null };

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

test("Staff Blood Requests pagination returns correct metadata", async (t) => {
  const originalFind = BloodRequest.find;
  const originalCount = BloodRequest.countDocuments;

  t.after(() => {
    BloodRequest.find = originalFind;
    BloodRequest.countDocuments = originalCount;
  });

  const records = [{ _id: "request-1" }];
  const { query, calls } = makeQuery(records);

  BloodRequest.find = () => query;
  BloodRequest.countDocuments = async () => 21;

  const response = makeResponse();

  await getBloodRequests(
    { query: { page: "2", limit: "10" } },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.total, 21);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.limit, 10);
  assert.equal(response.body.totalPages, 3);
  assert.deepEqual(response.body.requests, records);
  assert.equal(calls.skip, 10);
  assert.equal(calls.limit, 10);
});

test("Patient Blood Requests remain scoped to their patient profile", async (t) => {
  const originalFind = BloodRequest.find;
  const originalCount = BloodRequest.countDocuments;

  t.after(() => {
    BloodRequest.find = originalFind;
    BloodRequest.countDocuments = originalCount;
  });

  const records = [{ _id: "request-2" }];
  const { query, calls } = makeQuery(records);

  let capturedFilter;

  BloodRequest.find = (filter) => {
    capturedFilter = filter;
    return query;
  };

  BloodRequest.countDocuments = async () => 1;

  const response = makeResponse();

  await getMyBloodRequests(
    {
      user: { patientId: "patient-123" },
      query: { page: "1", limit: "5" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(capturedFilter.patientId, "patient-123");
  assert.equal(response.body.total, 1);
  assert.equal(response.body.page, 1);
  assert.equal(response.body.limit, 5);
  assert.deepEqual(response.body.requests, records);
  assert.equal(calls.skip, 0);
  assert.equal(calls.limit, 5);
});

test("Patient Blood Requests reject missing patient profile", async () => {
  const response = makeResponse();

  await getMyBloodRequests(
    {
      user: {},
      query: {},
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
});
