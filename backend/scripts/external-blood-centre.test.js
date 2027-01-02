
const test = require("node:test");
const assert = require("node:assert/strict");

const ExternalBloodCentre = require("../src/models/ExternalBloodCentre");
const controller = require("../src/controllers/externalBloodCentre.controller");
const centreRouter = require("../src/routes/externalBloodCentre.routes");
const { authorizeRoles } = require("../src/middleware/role.middleware");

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

test("External Blood Centre management", async (t) => {
  await t.test("registration rejects missing required fields", async () => {
    const response = makeResponse();

    await controller.createExternalBloodCentre(
      {
        body: {},
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.success, false);
  });

  await t.test("registration rejects an expired license date", async () => {
    const response = makeResponse();

    await controller.createExternalBloodCentre(
      {
        body: {
          centreName: "Example Blood Centre",
          registrationNumber: "REG-001",
          licenseNumber: "LIC-001",
          licenseValidUntil: "2020-01-01",
          contactPerson: "Test Person",
          email: "test@example.com",
          phone: "1234567890",
          address: {
            street: "Main Road",
            city: "Bengaluru",
            state: "Karnataka",
            country: "India",
          },
        },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.success, false);
  });

  await t.test("duplicate registration number is rejected", async (t) => {
    const originalFindOne = ExternalBloodCentre.findOne;

    t.after(() => {
      ExternalBloodCentre.findOne = originalFindOne;
    });

    ExternalBloodCentre.findOne = async () => ({
      _id: "existing-centre",
    });

    const response = makeResponse();

    await controller.createExternalBloodCentre(
      {
        body: {
          centreName: "Example Blood Centre",
          registrationNumber: "REG-001",
          licenseNumber: "LIC-001",
          licenseValidUntil: "2030-01-01",
          contactPerson: "Test Person",
          email: "test@example.com",
          phone: "1234567890",
          address: {
            street: "Main Road",
            city: "Bengaluru",
            state: "Karnataka",
            country: "India",
          },
        },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 409);
  });

  await t.test("verification rejects an expired license", async (t) => {
    const originalFindById = ExternalBloodCentre.findById;

    t.after(() => {
      ExternalBloodCentre.findById = originalFindById;
    });

    let saved = false;

    ExternalBloodCentre.findById = async () => ({
      active: true,
      licenseValidUntil: new Date("2020-01-01"),
      verificationStatus: "PENDING",
      verifiedBy: "admin-1",
      verifiedAt: new Date(),
      save: async function () {
        saved = true;
      },
    });

    const response = makeResponse();

    await controller.verifyExternalBloodCentre(
      {
        params: { id: "centre-1" },
        body: { verificationStatus: "VERIFIED" },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 409);
    assert.equal(saved, true);
  });

  await t.test("status update rejects non-boolean active values", async () => {
    const response = makeResponse();

    await controller.updateExternalBloodCentreStatus(
      {
        params: { id: "centre-1" },
        body: { active: "false" },
        user: { userId: "admin-1" },
      },
      response,
      (error) => assert.fail(error)
    );

    assert.equal(response.statusCode, 400);
  });
});

test("External Blood Centre route authorization", async (t) => {
  await t.test("ADMIN is authorized", () => {
    const response = makeResponse();
    let continued = false;

    authorizeRoles("ADMIN")(
      { user: { role: "ADMIN" } },
      response,
      () => {
        continued = true;
      }
    );

    assert.equal(continued, true);
  });

  await t.test("BLOOD_BANK_STAFF is denied admin-only access", () => {
    const response = makeResponse();

    authorizeRoles("ADMIN")(
      { user: { role: "BLOOD_BANK_STAFF" } },
      response,
      () => assert.fail("Unauthorized user should not continue")
    );

    assert.equal(response.statusCode, 403);
  });

  await t.test("all centre routes require authentication and role authorization", () => {
    const routes = centreRouter.stack.filter((layer) => layer.route);

    const globalMiddleware = centreRouter.stack.filter(
      (layer) => !layer.route
    );

    assert.equal(routes.length, 6);
    assert.equal(globalMiddleware.length, 1);
    assert.equal(globalMiddleware[0].handle.name, "authenticate");

    const expectedRoles = {
      "GET /": ["ADMIN", "BLOOD_BANK_STAFF"],
      "GET /:id": ["ADMIN", "BLOOD_BANK_STAFF"],
      "POST /": ["ADMIN"],
      "PATCH /:id": ["ADMIN"],
      "PATCH /:id/verification": ["ADMIN"],
      "PATCH /:id/status": ["ADMIN"],
    };

    for (const layer of routes) {
      const method = Object.keys(layer.route.methods)[0].toUpperCase();
      const key = `${method} ${layer.route.path}`;
      const allowedRoles = expectedRoles[key];

      assert.ok(allowedRoles, `Unexpected route: ${key}`);

      const roleMiddleware = layer.route.stack[0].handle;

      for (const role of ["ADMIN", "BLOOD_BANK_STAFF", "PATIENT"]) {
        const response = makeResponse();
        let continued = false;

        roleMiddleware(
          { user: { role } },
          response,
          () => {
            continued = true;
          }
        );

        assert.equal(
          continued,
          allowedRoles.includes(role),
          `Incorrect authorization for ${role} on ${key}`
        );

        if (!allowedRoles.includes(role)) {
          assert.equal(response.statusCode, 403);
        }
      }
    }
  });
});

test("successful external blood centre registration", async (t) => {
  const originalFindOne = ExternalBloodCentre.findOne;
  const originalCreate = ExternalBloodCentre.create;

  t.after(() => {
    ExternalBloodCentre.findOne = originalFindOne;
    ExternalBloodCentre.create = originalCreate;
  });

  let savedData;

  ExternalBloodCentre.findOne = async () => null;

  ExternalBloodCentre.create = async (data) => {
    savedData = data;
    return { _id: "centre-123", ...data };
  };

  const response = makeResponse();

  await controller.createExternalBloodCentre(
    {
      body: {
        centreName: "Bengaluru Blood Centre",
        registrationNumber: "REG-2027-001",
        licenseNumber: "LIC-2027-001",
        licenseValidUntil: "2030-12-31",
        contactPerson: "Dr. Test Person",
        email: "centre@example.com",
        phone: "9876543210",
        address: {
          street: "Main Road",
          city: "Bengaluru",
          state: "Karnataka",
          country: "India",
        },
      },
      user: { userId: "admin-1" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(savedData.createdBy, "admin-1");
  assert.equal(savedData.verificationStatus, undefined);
});

test("successful external blood centre license verification", async (t) => {
  const originalFindById = ExternalBloodCentre.findById;

  t.after(() => {
    ExternalBloodCentre.findById = originalFindById;
  });

  const centre = {
    active: true,
    licenseValidUntil: new Date("2030-12-31"),
    verificationStatus: "PENDING",
    verifiedBy: null,
    verifiedAt: null,
    verificationRemarks: "",
    save: async () => {},
  };

  ExternalBloodCentre.findById = async () => centre;

  const response = makeResponse();

  await controller.verifyExternalBloodCentre(
    {
      params: { id: "centre-123" },
      body: {
        verificationStatus: "VERIFIED",
        verificationRemarks: "License documents checked by administrator.",
      },
      user: { userId: "admin-1" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(centre.verificationStatus, "VERIFIED");
  assert.equal(centre.verifiedBy, "admin-1");
  assert.equal(
    centre.verificationRemarks,
    "License documents checked by administrator."
  );
  assert.ok(centre.verifiedAt instanceof Date);
});

test("external blood centre listing supports search and pagination", async (t) => {
  const originalFind = ExternalBloodCentre.find;
  const originalCountDocuments = ExternalBloodCentre.countDocuments;

  t.after(() => {
    ExternalBloodCentre.find = originalFind;
    ExternalBloodCentre.countDocuments = originalCountDocuments;
  });

  let capturedFilter;

  const centres = [
    { _id: "centre-123", centreName: "Bengaluru Blood Centre" },
  ];

  ExternalBloodCentre.find = (filter) => {
    capturedFilter = filter;

    return {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      skip() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => centres,
    };
  };

  ExternalBloodCentre.countDocuments = async () => 1;

  const response = makeResponse();

  await controller.getExternalBloodCentres(
    {
      query: {
        search: "Bengaluru",
        page: "1",
        limit: "10",
      },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.length, 1);
  assert.equal(response.body.pagination.total, 1);
  assert.ok(
    capturedFilter.$or.some((condition) => condition["address.city"])
  );
});

test("external blood centre can be deactivated and activated", async (t) => {
  const originalFindById = ExternalBloodCentre.findById;

  t.after(() => {
    ExternalBloodCentre.findById = originalFindById;
  });

  const centre = {
    active: true,
    save: async () => {},
  };

  ExternalBloodCentre.findById = async () => centre;

  const response = makeResponse();

  await controller.updateExternalBloodCentreStatus(
    {
      params: { id: "centre-123" },
      body: { active: false },
      user: { userId: "admin-1" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(centre.active, false);
  assert.equal(centre.updatedBy, "admin-1");

  const secondResponse = makeResponse();

  await controller.updateExternalBloodCentreStatus(
    {
      params: { id: "centre-123" },
      body: { active: true },
      user: { userId: "admin-1" },
    },
    secondResponse,
    (error) => assert.fail(error)
  );

  assert.equal(secondResponse.statusCode, 200);
  assert.equal(centre.active, true);
});

test("external blood centre details can be updated", async (t) => {
  const originalFindById = ExternalBloodCentre.findById;

  t.after(() => {
    ExternalBloodCentre.findById = originalFindById;
  });

  const centre = {
    centreName: "Old Centre Name",
    contactPerson: "Old Contact",
    verificationStatus: "PENDING",
    save: async () => {},
  };

  ExternalBloodCentre.findById = async () => centre;

  const response = makeResponse();

  await controller.updateExternalBloodCentre(
    {
      params: { id: "centre-123" },
      body: {
        centreName: "Updated Blood Centre",
        contactPerson: "Dr. New Contact",
      },
      user: { userId: "admin-1" },
    },
    response,
    (error) => assert.fail(error)
  );

  assert.equal(response.statusCode, 200);
  assert.equal(centre.centreName, "Updated Blood Centre");
  assert.equal(centre.contactPerson, "Dr. New Contact");
  assert.equal(centre.updatedBy, "admin-1");
});
