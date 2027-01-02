const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const BloodIssue = require("../src/models/BloodIssue");
const BloodDonation = require("../src/models/BloodDonation");
const BloodRequest = require("../src/models/BloodRequest");
const InvoiceCounter = require("../src/models/InvoiceCounter");
const bloodRequestController = require("../src/controllers/bloodRequest.controller");
const bloodRequestRouter = require("../src/routes/bloodRequest.routes");
const {
  createBloodRecordId,
  createWithUniqueBloodRecordId,
  validateDonationStatusTransition,
  validateIssueCreationStatus,
  validateRequestStatusTransition,
  validateScreeningTransition,
} = require("../src/utils/bloodBankWorkflow");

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

const routeRoleMiddleware = (method, path) => {
  const route = bloodRequestRouter.stack.find(
    (layer) => layer.route?.path === path && layer.route.methods[method]
  );
  return route?.route.stack[1].handle;
};

const checkRole = (middleware, role) => {
  const response = makeResponse();
  let continued = false;
  middleware(
    { user: { role } },
    response,
    () => {
      continued = true;
    }
  );
  return { response, continued };
};

test("Blood Bank Phase 11.1 security and integrity", async (t) => {
  await t.test("request creation rejects a patientId owned by another patient", async () => {
    const response = makeResponse();

    await bloodRequestController.createBloodRequest(
      {
        user: { userId: "user-a", patientId: "patient-a", role: "PATIENT" },
        body: {
          patientId: "patient-b",
          bloodGroup: "A+",
          componentType: "RED_CELLS",
          unitsRequired: 1,
          reason: "Surgery",
        },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
  });

  await t.test(
    "request creation uses the authenticated patient's profile",
    async (t) => {
      const originalCreate = BloodRequest.create;
      const originalFindById = BloodRequest.findById;
      const originalCounterFindOneAndUpdate =
        InvoiceCounter.findOneAndUpdate;

      t.after(() => {
        BloodRequest.create = originalCreate;
        BloodRequest.findById = originalFindById;
        InvoiceCounter.findOneAndUpdate =
          originalCounterFindOneAndUpdate;
      });

      let createdDocument;

      // Mock sequential request counter.
      InvoiceCounter.findOneAndUpdate = async () => ({
        sequence: 1,
      });

      // Mock blood request creation.
      BloodRequest.create = async (document) => {
        createdDocument = document;
        return { _id: "request-a" };
      };

      // Mock populated request retrieval.
      BloodRequest.findById = () => ({
        populate: () => ({
          populate: async () => ({ _id: "request-a" }),
        }),
      });

      const response = makeResponse();

      await bloodRequestController.createBloodRequest(
        {
          user: {
            userId: "user-a",
            patientId: "patient-a",
            role: "PATIENT",
          },
          body: {
            bloodGroup: "A+",
            componentType: "RED_CELLS",
            unitsRequired: 1,
            reason: "Surgery",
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
      assert.equal(createdDocument.patientId, "patient-a");
      assert.equal(createdDocument.requestId.startsWith("BR-"), true);
    }
  );

  await t.test("a patient cannot retrieve another patient's request", async (t) => {
    const originalFindById = BloodRequest.findById;
    t.after(() => {
      BloodRequest.findById = originalFindById;
    });

    BloodRequest.findById = async () => ({ patientId: "patient-b" });
    const response = makeResponse();

    await bloodRequestController.getBloodRequestById(
      {
        params: { id: "request-b" },
        user: { patientId: "patient-a", role: "PATIENT" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
  });

  await t.test("request route permissions remain patient-only for creation and staff/admin for queue access", () => {
    const createRole = routeRoleMiddleware("post", "/");
    const queueRole = routeRoleMiddleware("get", "/");

    assert.equal(checkRole(createRole, "PATIENT").continued, true);
    assert.equal(checkRole(createRole, "DOCTOR").response.statusCode, 403);
    assert.equal(checkRole(queueRole, "BLOOD_BANK_STAFF").continued, true);
    assert.equal(checkRole(queueRole, "ADMIN").continued, true);
    assert.equal(checkRole(queueRole, "DOCTOR").response.statusCode, 403);
  });


await t.test("doctor requisition routes are accessible only to doctors", () => {
  const doctorRoutes = [
    { method: "post", path: "/doctor" },
    { method: "get", path: "/doctor/my" },
    { method: "get", path: "/doctor/:id" },
  ];

  for (const route of doctorRoutes) {
    const doctorRole = routeRoleMiddleware(route.method, route.path);

    assert.ok(
      doctorRole,
      `${route.method.toUpperCase()} ${route.path} must exist`
    );

    assert.equal(
      checkRole(doctorRole, "DOCTOR").continued,
      true
    );

    assert.equal(
      checkRole(doctorRole, "PATIENT").response.statusCode,
      403
    );

    assert.equal(
      checkRole(doctorRole, "BLOOD_BANK_STAFF").response.statusCode,
      403
    );

    assert.equal(
      checkRole(doctorRole, "ADMIN").response.statusCode,
      403
    );
  }
});

  for (const role of ["BLOOD_BANK_STAFF", "ADMIN"]) {
    await t.test(`${role} can retrieve an authorized request`, async (t) => {
      const originalFindById = BloodRequest.findById;
      t.after(() => {
        BloodRequest.findById = originalFindById;
      });

      const request = {
        patientId: "patient-b",
        populate: async () => request,
      };
      BloodRequest.findById = async () => request;
      const response = makeResponse();

      await bloodRequestController.getBloodRequestById(
        {
          params: { id: "request-b" },
          user: { patientId: null, role },
        },
        response,
        (error) => assert.fail(error)
      );

      assert.equal(response.statusCode, 200);
      assert.equal(response.body.request, request);
    });
  }

  await t.test("request fulfillment requires enough issued units", async (t) => {
    const originalRequestFindById = BloodRequest.findById;
    const originalIssueFind = BloodIssue.find;
    t.after(() => {
      BloodRequest.findById = originalRequestFindById;
      BloodIssue.find = originalIssueFind;
    });

    let saved = false;
    BloodRequest.findById = async () => ({
      _id: "request-a",
      status: "APPROVED",
      unitsRequired: 3,
      save: async () => {
        saved = true;
      },
    });
    BloodIssue.find = () => ({
      select: async () => [{ unitsIssued: 2 }],
    });

    const response = makeResponse();
    await bloodRequestController.updateBloodRequestStatus(
      {
        params: { id: "request-a" },
        body: { status: "FULFILLED" },
        user: { userId: "staff-a" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
    assert.equal(saved, false);
  });

  await t.test("doctor requisition approval requires review remarks", async (t) => {
    const originalRequestFindById = BloodRequest.findById;
    const originalIssueFind = BloodIssue.find;

    t.after(() => {
      BloodRequest.findById = originalRequestFindById;
      BloodIssue.find = originalIssueFind;
    });

    let saved = false;

    BloodRequest.findById = async () => ({
      _id: "request-doctor-a",
      requestSource: "DOCTOR",
      status: "REQUESTED",
      unitsRequired: 2,
      save: async () => {
        saved = true;
      },
    });

    BloodIssue.find = () => ({
      select: async () => [],
    });

    const response = makeResponse();

    await bloodRequestController.updateBloodRequestStatus(
      {
        params: { id: "request-doctor-a" },
        body: { status: "APPROVED" },
        user: { userId: "staff-a" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
    assert.equal(saved, false);
  });

  await t.test("doctor requisition approval records reviewer and remarks", async (t) => {
    const originalRequestFindById = BloodRequest.findById;
    const originalIssueFind = BloodIssue.find;

    t.after(() => {
      BloodRequest.findById = originalRequestFindById;
      BloodIssue.find = originalIssueFind;
    });

    const request = {
      _id: "request-doctor-b",
      requestSource: "DOCTOR",
      status: "REQUESTED",
      unitsRequired: 2,
      save: async () => {},
    };

    let findCallCount = 0;

    BloodRequest.findById = () => {
      findCallCount += 1;

      if (findCallCount === 1) {
        return Promise.resolve(request);
      }

      return {
        populate() {
          return this;
        },
        then(resolve) {
          resolve(request);
        },
      };
    };

    BloodIssue.find = () => ({
      select: async () => [],
    });

    const response = makeResponse();

    await bloodRequestController.updateBloodRequestStatus(
      {
        params: { id: "request-doctor-b" },
        body: {
          status: "APPROVED",
          reviewRemarks: "Clinical documentation reviewed.",
        },
        user: { userId: "staff-b" },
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

    assert.equal(response.statusCode, 200);
    assert.equal(request.status, "APPROVED");
    assert.equal(String(request.reviewedBy), "staff-b");
    assert.ok(request.reviewedAt instanceof Date);
    assert.equal(request.reviewRemarks, "Clinical documentation reviewed.");
  });

  await t.test("request and donation transition rules reject invalid changes", () => {
    assert.match(
      validateRequestStatusTransition("REQUESTED", "FULFILLED", 0, 2),
      /cannot transition/
    );
    assert.match(
      validateRequestStatusTransition("APPROVED", "FULFILLED", 1, 2),
      /cannot be fulfilled/
    );
    assert.equal(
      validateRequestStatusTransition("APPROVED", "FULFILLED", 2, 2),
      null
    );

    assert.match(
      validateDonationStatusTransition("REGISTERED", "ACCEPTED", "PASSED"),
      /acceptance action/
    );
    assert.match(
      validateDonationStatusTransition("ACCEPTED", "REJECTED", "PASSED"),
      /cannot transition/
    );
    assert.match(validateScreeningTransition("PASSED", "FAILED"), /cannot transition/);
  });

  await t.test("accepted donations reject later status changes", async (t) => {
    const originalFindById = BloodDonation.findById;
    t.after(() => {
      BloodDonation.findById = originalFindById;
    });

    let saved = false;
    BloodDonation.findById = async () => ({
      donationStatus: "ACCEPTED",
      screeningStatus: "PASSED",
      save: async () => {
        saved = true;
      },
    });
    const controller = require("../src/controllers/bloodDonation.controller");
    const response = makeResponse();

    await controller.updateBloodDonationStatus(
      {
        params: { id: "donation-a" },
        body: { donationStatus: "REJECTED" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 409);
    assert.equal(saved, false);
  });

  await t.test("failed screening moves a donation into rejected state", async (t) => {
    const originalFindById = BloodDonation.findById;
    t.after(() => {
      BloodDonation.findById = originalFindById;
    });

    const donation = {
      donationStatus: "REGISTERED",
      screeningStatus: "PENDING",
      save: async () => donation,
    };
    BloodDonation.findById = async () => donation;
    const controller = require("../src/controllers/bloodDonation.controller");
    const response = makeResponse();

    await controller.updateBloodDonationStatus(
      {
        params: { id: "donation-a" },
        body: { screeningStatus: "FAILED" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 200);
    assert.equal(donation.screeningStatus, "FAILED");
    assert.equal(donation.donationStatus, "REJECTED");
  });

  await t.test("passed screening moves a registered donation into screening", async (t) => {
    const originalFindById = BloodDonation.findById;
    t.after(() => {
      BloodDonation.findById = originalFindById;
    });

    const donation = {
      donationStatus: "REGISTERED",
      screeningStatus: "PENDING",
      save: async () => donation,
    };
    BloodDonation.findById = async () => donation;
    const controller = require("../src/controllers/bloodDonation.controller");
    const response = makeResponse();

    await controller.updateBloodDonationStatus(
      {
        params: { id: "donation-a" },
        body: { screeningStatus: "PASSED" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 200);
    assert.equal(donation.screeningStatus, "PASSED");
    assert.equal(donation.donationStatus, "SCREENING");
  });

  await t.test("donation acceptance updates inventory inside a transaction", async (t) => {
    const originalStartSession = mongoose.startSession;
    const originalDonationFindOneAndUpdate = BloodDonation.findOneAndUpdate;
    const BloodInventory = require("../src/models/BloodInventory");
    const originalInventoryUpdate = BloodInventory.findOneAndUpdate;
    let transactionCallbackRan = false;
    let sessionEnded = false;
    let inventorySaved = false;
    const session = {
      withTransaction: async (callback) => {
        transactionCallbackRan = true;
        await callback();
      },
      endSession: async () => {
        sessionEnded = true;
      },
    };

    t.after(() => {
      mongoose.startSession = originalStartSession;
      BloodDonation.findOneAndUpdate = originalDonationFindOneAndUpdate;
      BloodInventory.findOneAndUpdate = originalInventoryUpdate;
    });

    mongoose.startSession = async () => session;
    const donation = {
      donorBloodGroup: "A+",
      componentType: "RED_CELLS",
      unitsDonated: 2,
    };
    BloodDonation.findOneAndUpdate = async () => donation;
    BloodInventory.findOneAndUpdate = async () => ({
      _id: { toString: () => "inventory-a" },
      unitsAvailable: 7,
      minimumRequiredUnits: 5,
      save: async () => {
        inventorySaved = true;
      },
    });

    const events = [];
    const controller = require("../src/controllers/bloodDonation.controller");
    const response = makeResponse();

    await controller.acceptBloodDonation(
      {
        params: { id: "donation-a" },
        user: { userId: "staff-a" },
        app: {
          get: (name) =>
            name === "io"
              ? { to: () => ({ to: () => ({ emit: (...args) => events.push(args) }) }) }
              : { emit: (...args) => events.push(args) },
        },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(transactionCallbackRan, true);
    assert.equal(inventorySaved, true);
    assert.equal(sessionEnded, true);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.donation, donation);
    assert.equal(response.body.inventory.status, "AVAILABLE");
    assert.equal(events.length, 2);
  });

  await t.test("issue creation cannot set a cancelled status", () => {
    assert.equal(validateIssueCreationStatus(undefined), null);
    assert.equal(validateIssueCreationStatus("ISSUED"), null);
    assert.match(validateIssueCreationStatus("CANCELLED"), /not available/);
  });

  await t.test("Blood Bank IDs are collision-resistant and duplicate IDs retry", async () => {
    const firstId = createBloodRecordId("BRQ");
    const secondId = createBloodRecordId("BRQ");
    assert.match(firstId, /^BRQ-[A-F0-9]{32}$/);
    assert.notEqual(firstId, secondId);

    const attemptedIds = [];
    const model = {
      async create(document) {
        attemptedIds.push(document.requestId);
        if (attemptedIds.length === 1) {
          const error = new Error("duplicate request ID");
          error.code = 11000;
          error.keyPattern = { requestId: 1 };
          throw error;
        }
        return document;
      },
    };

    const created = await createWithUniqueBloodRecordId(
      model,
      "requestId",
      "BRQ",
      { unitsRequired: 1 }
    );

    assert.equal(attemptedIds.length, 2);
    assert.notEqual(attemptedIds[0], attemptedIds[1]);
    assert.equal(created.requestId, attemptedIds[1]);
  });
});
