const test = require("node:test");
const assert = require("node:assert/strict");

const BloodIssue = require("../src/models/BloodIssue");
const Patient = require("../src/models/Patient");

const {
  getBloodIssues,
  getMyBloodIssues,
} = require("../src/controllers/bloodIssue.controller");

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
  const calls = { skip: null, limit: null };

  const query = {
    populate() {
      return this;
    },
    sort() {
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

test("Staff Blood Issues pagination returns correct metadata", async (t) => {
  const originalFind = BloodIssue.find;
  const originalCount = BloodIssue.countDocuments;

  t.after(() => {
    BloodIssue.find = originalFind;
    BloodIssue.countDocuments = originalCount;
  });

  const records = [{ _id: "issue-1" }];
  const { query, calls } = makeQuery(records);

  BloodIssue.find = () => query;
  BloodIssue.countDocuments = async () => 21;

  const response = makeResponse();

  await getBloodIssues(
    { query: { page: "2", limit: "10" } },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.total, 21);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.limit, 10);
  assert.equal(response.body.totalPages, 3);
  assert.deepEqual(response.body.issues, records);
  assert.equal(calls.skip, 10);
  assert.equal(calls.limit, 10);
});

test("Patient Blood Issues pagination stays scoped to the patient", async (t) => {
  const originalPatientFindOne = Patient.findOne;
  const originalFind = BloodIssue.find;
  const originalCount = BloodIssue.countDocuments;

  t.after(() => {
    Patient.findOne = originalPatientFindOne;
    BloodIssue.find = originalFind;
    BloodIssue.countDocuments = originalCount;
  });

  Patient.findOne = async () => ({ _id: "patient-123" });

  const records = [{ _id: "issue-2" }];
  const { query, calls } = makeQuery(records);

  let capturedFilter;

  BloodIssue.find = (filter) => {
    capturedFilter = filter;
    return query;
  };

  BloodIssue.countDocuments = async () => 1;

  const response = makeResponse();

  await getMyBloodIssues(
    {
      user: { userId: "user-123" },
      query: { page: "1", limit: "5" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(capturedFilter, { patientId: "patient-123" });
  assert.equal(response.body.total, 1);
  assert.equal(response.body.page, 1);
  assert.equal(response.body.limit, 5);
  assert.deepEqual(response.body.issues, records);
  assert.equal(calls.skip, 0);
  assert.equal(calls.limit, 5);
});

test("Patient Blood Issues reject missing patient profile", async (t) => {
  const originalPatientFindOne = Patient.findOne;

  t.after(() => {
    Patient.findOne = originalPatientFindOne;
  });

  Patient.findOne = async () => null;

  const response = makeResponse();

  await getMyBloodIssues(
    {
      user: { userId: "user-without-profile" },
      query: {},
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
});