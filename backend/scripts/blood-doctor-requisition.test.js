const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createDoctorBloodRequisition,
  getMyDoctorBloodRequisitions,
  getDoctorBloodRequisitionById,
} = require("../src/controllers/bloodRequest.controller");
const Patient = require("../src/models/Patient");
const Appointment = require("../src/models/Appointment");
const BloodRequest = require("../src/models/BloodRequest");
const InvoiceCounter = require("../src/models/InvoiceCounter");

function makeResponse() {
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

test("Doctor requisition rejects missing required fields", async () => {
  const response = makeResponse();

  await createDoctorBloodRequisition(
    {
      user: { doctorId: "doctor-123", userId: "user-123" },
      body: {},
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Doctor requisition requires an active doctor profile", async () => {
  const response = makeResponse();

  await createDoctorBloodRequisition(
    {
      user: { userId: "user-123" },
      body: {
        patientId: "507f1f77bcf86cd799439011",
        appointmentId: "507f1f77bcf86cd799439012",
        bloodGroup: "O+",
        componentType: "RED_CELLS",
        unitsRequired: 2,
        reason: "Clinical requirement",
        clinicalIndication: "Documented clinical indication",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
});

test("Doctor cannot requisition blood using another doctor's appointment", async (t) => {
  const originalPatientFindOne = Patient.findOne;
  const originalAppointmentFindOne = Appointment.findOne;

  t.after(() => {
    Patient.findOne = originalPatientFindOne;
    Appointment.findOne = originalAppointmentFindOne;
  });

  Patient.findOne = async () => ({
    _id: "507f1f77bcf86cd799439011",
  });

  let capturedAppointmentFilter;

  Appointment.findOne = async (filter) => {
    capturedAppointmentFilter = filter;
    return null;
  };

  const response = makeResponse();

  await createDoctorBloodRequisition(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
        userId: "507f1f77bcf86cd799439014",
      },
      body: {
        patientId: "507f1f77bcf86cd799439011",
        appointmentId: "507f1f77bcf86cd799439012",
        bloodGroup: "O+",
        componentType: "RED_CELLS",
        unitsRequired: 2,
        reason: "Clinical requirement",
        clinicalIndication: "Documented clinical indication",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(
    capturedAppointmentFilter.doctorId,
    "507f1f77bcf86cd799439013"
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
});

test("Doctor requisition rejects invalid patient and appointment IDs", async () => {
  const response = makeResponse();

  await createDoctorBloodRequisition(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
        userId: "507f1f77bcf86cd799439014",
      },
      body: {
        patientId: "invalid-patient-id",
        appointmentId: "invalid-appointment-id",
        bloodGroup: "O+",
        componentType: "RED_CELLS",
        unitsRequired: 2,
        reason: "Clinical requirement",
        clinicalIndication: "Documented clinical indication",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Doctor requisition rejects zero or fractional blood units", async () => {
  for (const unitsRequired of [0, 1.5, -2]) {
    const response = makeResponse();

    await createDoctorBloodRequisition(
      {
        user: {
          doctorId: "507f1f77bcf86cd799439013",
          userId: "507f1f77bcf86cd799439014",
        },
        body: {
          patientId: "507f1f77bcf86cd799439011",
          appointmentId: "507f1f77bcf86cd799439012",
          bloodGroup: "O+",
          componentType: "RED_CELLS",
          unitsRequired,
          reason: "Clinical requirement",
          clinicalIndication: "Documented clinical indication",
        },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.success, false);
  }
});

test("Doctor successfully submits a blood requisition", async (t) => {
  const originalPatientFindOne = Patient.findOne;
  const originalAppointmentFindOne = Appointment.findOne;

  const originalBloodRequestCreate = BloodRequest.create;
  const originalBloodRequestFindById = BloodRequest.findById;

  const originalCounterFindOneAndUpdate =
    InvoiceCounter.findOneAndUpdate;

  t.after(() => {
    Patient.findOne = originalPatientFindOne;
    Appointment.findOne = originalAppointmentFindOne;

    BloodRequest.create = originalBloodRequestCreate;
    BloodRequest.findById = originalBloodRequestFindById;

    InvoiceCounter.findOneAndUpdate =
      originalCounterFindOneAndUpdate;
  });

  Patient.findOne = async () => ({
    _id: "507f1f77bcf86cd799439011",
  });

  Appointment.findOne = async () => ({
    _id: "507f1f77bcf86cd799439012",
  });

  // Mock sequential request counter.
  InvoiceCounter.findOneAndUpdate = async () => ({
    sequence: 2,
  });

  let savedRequest;

  BloodRequest.create = async (document) => {
    savedRequest = document;
    return {
      _id: "507f1f77bcf86cd799439015",
    };
  };

  const populatedRequest = {
    _id: "507f1f77bcf86cd799439015",
  };

  BloodRequest.findById = () => ({
    populate() {
      return this;
    },

    then(resolve) {
      resolve(populatedRequest);
    },
  });

  const response = makeResponse();

  await createDoctorBloodRequisition(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
        userId: "507f1f77bcf86cd799439014",
      },
      body: {
        patientId: "507f1f77bcf86cd799439011",
        appointmentId: "507f1f77bcf86cd799439012",
        bloodGroup: "O+",
        componentType: "RED_CELLS",
        unitsRequired: 2,
        reason: "Clinical requirement",
        clinicalIndication: "Documented clinical indication",
      },
      app: {
        get: () => ({
          to: () => ({
            emit: () => {},
          }),
        }),
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(savedRequest.requestSource, "DOCTOR");
  assert.equal(savedRequest.status, "REQUESTED");
  assert.equal(savedRequest.doctorId, "507f1f77bcf86cd799439013");
  assert.equal(savedRequest.patientId, "507f1f77bcf86cd799439011");
  assert.equal(savedRequest.unitsRequired, 2);
});

test("BloodRequest schema preserves doctor clinical requisition fields", async () => {
  const BloodRequest = require("../src/models/BloodRequest");

  const request = new BloodRequest({
    requestId: "BRQ-TEST-001",
    patientId: "507f1f77bcf86cd799439011",
    requestedBy: "507f1f77bcf86cd799439014",
    doctorId: "507f1f77bcf86cd799439013",
    appointmentId: "507f1f77bcf86cd799439012",
    requestSource: "DOCTOR",
    bloodGroup: "O+",
    componentType: "RED_CELLS",
    unitsRequired: 2,
    reason: "Planned surgery",
    clinicalIndication: "Documented clinical indication",
    transfusionDate: new Date("2027-02-15"),
    reviewRemarks: "Awaiting authorized review",
  });

  assert.equal(request.requestSource, "DOCTOR");
  assert.equal(request.clinicalIndication, "Documented clinical indication");
  assert.equal(request.unitsRequired, 2);
  assert.equal(request.status, "REQUESTED");
  assert.equal(request.reviewRemarks, "Awaiting authorized review");
  assert.equal(request.reviewedBy, null);
  assert.equal(request.reviewedAt, null);

  await request.validate();
});

test("Doctor requisition list requires an active doctor profile", async () => {
  const response = makeResponse();

  await getMyDoctorBloodRequisitions(
    {
      user: { userId: "507f1f77bcf86cd799439014" },
      query: {},
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
});

test("Doctor requisition list is restricted to the authenticated doctor", async (t) => {
  const originalFind = BloodRequest.find;
  const originalCountDocuments = BloodRequest.countDocuments;

  t.after(() => {
    BloodRequest.find = originalFind;
    BloodRequest.countDocuments = originalCountDocuments;
  });

  let capturedFilter;

  const requests = [
    { _id: "507f1f77bcf86cd799439015" },
  ];

  BloodRequest.find = (filter) => {
    capturedFilter = filter;

    return {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      then(resolve) {
        resolve(requests);
      },
    };
  };

  BloodRequest.countDocuments = async () => 1;

  const response = makeResponse();

  await getMyDoctorBloodRequisitions(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
      },
      query: {},
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(
    String(capturedFilter.doctorId),
    "507f1f77bcf86cd799439013"
  );
  assert.equal(capturedFilter.requestSource, "DOCTOR");
  assert.equal(response.body.requests.length, 1);
});

test("Doctor cannot access another doctor's requisition", async (t) => {
  const originalFindOne = BloodRequest.findOne;

  t.after(() => {
    BloodRequest.findOne = originalFindOne;
  });

  let capturedFilter;

  BloodRequest.findOne = (filter) => {
    capturedFilter = filter;

    return {
      populate() {
        return this;
      },
      then(resolve) {
        resolve(null);
      },
    };
  };

  const response = makeResponse();

  await getDoctorBloodRequisitionById(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
      },
      params: {
        id: "507f1f77bcf86cd799439015",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(
    String(capturedFilter.doctorId),
    "507f1f77bcf86cd799439013"
  );
  assert.equal(capturedFilter.requestSource, "DOCTOR");
});

test("Doctor requisition detail rejects invalid requisition ID", async () => {
  const response = makeResponse();

  await getDoctorBloodRequisitionById(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
      },
      params: {
        id: "invalid-id",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.success, false);
});

test("Doctor can retrieve their own blood requisition", async (t) => {
  const originalFindOne = BloodRequest.findOne;

  t.after(() => {
    BloodRequest.findOne = originalFindOne;
  });

  const populatedRequest = {
    _id: "507f1f77bcf86cd799439015",
    requestSource: "DOCTOR",
    status: "REQUESTED",
  };

  let capturedFilter;

  BloodRequest.findOne = (filter) => {
    capturedFilter = filter;

    return {
      populate() {
        return this;
      },
      then(resolve) {
        resolve(populatedRequest);
      },
    };
  };

  const response = makeResponse();

  await getDoctorBloodRequisitionById(
    {
      user: {
        doctorId: "507f1f77bcf86cd799439013",
      },
      params: {
        id: "507f1f77bcf86cd799439015",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.request.status, "REQUESTED");
  assert.equal(
    String(capturedFilter.doctorId),
    "507f1f77bcf86cd799439013"
  );
});
