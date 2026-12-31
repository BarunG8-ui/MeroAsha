require("dotenv").config({
  path: require("path").join(__dirname, "..", ".env"),
});

process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const TEST_DB = "meroasha_pharmacy_test";

const User = require("../src/models/User");
const Department = require("../src/models/Department");
const Patient = require("../src/models/Patient");
const Doctor = require("../src/models/Doctor");
const Medicine = require("../src/models/Medicine");
const MedicineStock = require("../src/models/MedicineStock");
const Prescription = require("../src/models/Prescription");
const PharmacyTransaction = require("../src/models/PharmacyTransaction");

const app = require("../src/app");

let server;
let baseUrl;
let pharmacist;
let receptionist;
let patient;
let doctor;
let department;

const created = {
  users: [],
  departments: [],
  patients: [],
  doctors: [],
  medicines: [],
  stocks: [],
  prescriptions: [],
  transactions: [],
};

const runId = Date.now().toString();

function track(collection, document) {
  created[collection].push(document._id);
  return document;
}

function tokenFor(user) {
  return jwt.sign(
    { userId: user._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: "30m" }
  );
}

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.token
        ? { Authorization: `Bearer ${options.token}` }
        : {}),
      ...options.headers,
    },
    body: options.body
      ? JSON.stringify(options.body)
      : undefined,
  });

  const body = await response.json();

  return { status: response.status, body };
}

async function createMedicine(
  name,
  prescriptionRequired,
  options = {}
) {
  return track(
    "medicines",
    await Medicine.create({
      name: `${name} ${runId}`,
      genericName: `${name} Generic`,
      category: "TABLET",
      productCategory: "MEDICINES",
      strength: "500 mg",
      dosageForm: "Tablet",
      prescriptionRequired,
      unitPrice: 10,
      hsnCode: options.hsnCode || "",
      gstRate: options.gstRate ?? 0,
      active: true,
    })
  );
}

async function createStock(medicine, batchNumber, quantity, expiryDays, price = 10) {
  return track(
    "stocks",
    await MedicineStock.create({
      medicineId: medicine._id,
      batchNumber: `${batchNumber}-${runId}`,
      quantity,
      availableQuantity: quantity,
      expiryDate: new Date(
        Date.now() + expiryDays * 24 * 60 * 60 * 1000
      ),
      purchasePrice: 5,
      sellingPrice: price,
      supplier: "Pharmacy Integration Test",
      active: true,
    })
  );
}

async function createPrescription(medicine, quantity, prescriptionCode) {
  return track(
    "prescriptions",
    await Prescription.create({
      prescriptionId: `${prescriptionCode}-${runId}`,
      patientId: patient._id,
      doctorId: doctor._id,
      medicines: [
        {
          medicineId: medicine._id,
          medicineName: medicine.name,
          dosage: "1 tablet",
          frequency: "Twice daily",
          duration: "5 days",
          quantity,
          dispensedQuantity: 0,
          instructions: "After food",
        },
      ],
      status: "ACTIVE",
    })
  );
}

test("MeroAsha Pharmacy Integration Tests", async (t) => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is missing");
  assert.ok(process.env.JWT_SECRET, "JWT_SECRET is missing");

  // Only allow a local MongoDB test database.
  const uri = new URL(process.env.MONGODB_URI);

  assert.ok(
    ["127.0.0.1", "localhost", "::1"].includes(uri.hostname),
    "Safety stop: pharmacy tests only allow local MongoDB"
  );

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(
    mongoose.connection.name,
    TEST_DB,
    "Connected to the wrong database"
  );

  console.log(`\nConnected safely to ${TEST_DB}`);

  const models = [
    User,
    Department,
    Patient,
    Doctor,
    Medicine,
    MedicineStock,
    Prescription,
    PharmacyTransaction,
  ];

  // Migrate the old invoice index in the isolated test database.
  const existingIndexes = await PharmacyTransaction.collection.indexes();
  const oldInvoiceIndex = existingIndexes.find(
    (index) =>
      index.name === "invoiceNumber_1" &&
      index.key?.invoiceNumber === 1 &&
      (!index.unique || !index.sparse)
  );

  if (oldInvoiceIndex) {
    await PharmacyTransaction.collection.dropIndex("invoiceNumber_1");
    console.log("Removed outdated test invoice index.");
  }

  await Promise.all(models.map((model) => model.init()));

  department = track(
    "departments",
    await Department.create({
      name: `Pharmacy Test Department ${runId}`,
      code: `PT${runId.slice(-6)}`,
    })
  );

  pharmacist = track(
    "users",
    await User.create({
      name: "Test Pharmacist",
      email: `pharmacist-${runId}@test.local`,
      passwordHash: "integration-test-only",
      role: "PHARMACIST",
    })
  );

  receptionist = track(
    "users",
    await User.create({
      name: "Test Pharmacy Receptionist",
      email: `reception-${runId}@test.local`,
      passwordHash: "integration-test-only",
      role: "PHARMACY_RECEPTIONIST",
    })
  );

  const patientUser = track(
    "users",
    await User.create({
      name: "Test Patient",
      email: `patient-${runId}@test.local`,
      passwordHash: "integration-test-only",
      role: "PATIENT",
    })
  );

  const doctorUser = track(
    "users",
    await User.create({
      name: "Test Doctor",
      email: `doctor-${runId}@test.local`,
      passwordHash: "integration-test-only",
      role: "DOCTOR",
    })
  );

  patient = track(
    "patients",
    await Patient.create({
      userId: patientUser._id,
      patientId: `TEST-P-${runId}`,
    })
  );

  doctor = track(
    "doctors",
    await Doctor.create({
      userId: doctorUser._id,
      doctorId: `TEST-D-${runId}`,
      departmentId: department._id,
      specialization: "General Medicine",
      qualification: "MBBS",
    })
  );

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const pharmacistToken = tokenFor(pharmacist);
  const receptionistToken = tokenFor(receptionist);
  const doctorToken = tokenFor(doctorUser);

  await t.test("1. Reject requests without authentication", async () => {
    const result = await api("/api/pharmacy/prescriptions");

    assert.equal(result.status, 401);
    assert.equal(result.body.success, false);
  });

  await t.test("2. Receptionist cannot add medicine stock", async () => {
    const result = await api("/api/medicine-stock", {
      method: "POST",
      token: receptionistToken,
      body: {},
    });

    assert.equal(result.status, 403);
  });

  await t.test("3. Doctor can view stock but cannot use pharmacy checkout", async () => {
    const stockView = await api("/api/medicine-stock", {
      token: doctorToken,
    });

    assert.equal(stockView.status, 200);

    const checkout = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: doctorToken,
      body: { items: [] },
    });

    assert.equal(checkout.status, 403);
  });

  await t.test("4. Dispense prescription using FEFO batches", async () => {
    const medicine = await createMedicine("FEFO Medicine", true);

    const earlierBatch = await createStock(
      medicine,
      "EARLY",
      2,
      10,
      10
    );

    const laterBatch = await createStock(
      medicine,
      "LATE",
      3,
      30,
      12
    );

    const prescription = await createPrescription(
      medicine,
      5,
      "FEFO"
    );

    const result = await api("/api/pharmacy/dispense", {
      method: "POST",
      token: pharmacistToken,
      body: { prescriptionId: prescription._id },
    });

    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);

    // Verify automatically generated hospital invoice.
    assert.match(
      result.body.transaction.invoiceNumber,
      /^HOS-\d{8}-\d{6}$/
    );
    assert.ok(result.body.transaction.invoiceIssuedAt);
    assert.ok(!Number.isNaN(
      new Date(result.body.transaction.invoiceIssuedAt).getTime()
    ));

    assert.equal(
      result.body.transaction.items.length,
      2
    );

    const firstBatchAfter = await MedicineStock.findById(
      earlierBatch._id
    );

    const secondBatchAfter = await MedicineStock.findById(
      laterBatch._id
    );

    assert.equal(firstBatchAfter.availableQuantity, 0);
    assert.equal(firstBatchAfter.quantity, 2);

    assert.equal(secondBatchAfter.availableQuantity, 0);
    assert.equal(secondBatchAfter.quantity, 3);

    const savedPrescription = await Prescription.findById(
      prescription._id
    );

    assert.equal(savedPrescription.status, "DISPENSED");
    assert.equal(
      savedPrescription.medicines[0].dispensedQuantity,
      5
    );

    track(
      "transactions",
      { _id: result.body.transaction._id }
    );

    console.log("FEFO allocation and original quantities verified.");
  });

  await t.test("5. Support partial and subsequent dispensing", async () => {
    const medicine = await createMedicine("Partial Medicine", true);

    const firstBatch = await createStock(
      medicine,
      "PARTIAL-A",
      2,
      20
    );

    const prescription = await createPrescription(
      medicine,
      5,
      "PARTIAL"
    );

    const firstResult = await api("/api/pharmacy/dispense", {
      method: "POST",
      token: pharmacistToken,
      body: { prescriptionId: prescription._id },
    });

    assert.equal(firstResult.status, 201);
    assert.equal(
      firstResult.body.transaction.dispensingStatus,
      "PARTIALLY_DISPENSED"
    );

    let saved = await Prescription.findById(prescription._id);

    assert.equal(saved.status, "PARTIALLY_DISPENSED");
    assert.equal(saved.medicines[0].dispensedQuantity, 2);

    track(
      "transactions",
      { _id: firstResult.body.transaction._id }
    );

    const secondBatch = await createStock(
      medicine,
      "PARTIAL-B",
      3,
      40
    );

    const secondResult = await api("/api/pharmacy/dispense", {
      method: "POST",
      token: pharmacistToken,
      body: { prescriptionId: prescription._id },
    });

    assert.equal(secondResult.status, 201);

    saved = await Prescription.findById(prescription._id);

    assert.equal(saved.status, "DISPENSED");
    assert.equal(saved.medicines[0].dispensedQuantity, 5);

    const stockA = await MedicineStock.findById(firstBatch._id);
    const stockB = await MedicineStock.findById(secondBatch._id);

    assert.equal(stockA.availableQuantity, 0);
    assert.equal(stockB.availableQuantity, 0);

    track(
      "transactions",
      { _id: secondResult.body.transaction._id }
    );
  });

  await t.test("6. Complete retail OTC sale with discount and payment", async () => {
    const medicine = await createMedicine("OTC Medicine", false);
    const stock = await createStock(
      medicine,
      "OTC",
      10,
      60,
      10
    );

    const result = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: receptionistToken,
      body: {
        items: [
          {
            stockId: stock._id,
            quantity: 2,
          },
        ],
        discountPercentage: 10,
        paymentMethod: "UPI",
        amountPaid: 18,
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);

    const transaction = result.body.transaction;

    assert.equal(transaction.saleType, "OTC");
    assert.equal(transaction.channel, "RETAIL");
    assert.equal(transaction.subtotal, 20);
    assert.equal(transaction.discountAmount, 2);
    assert.equal(transaction.totalAmount, 18);
    assert.equal(transaction.paymentStatus, "PAID");

    const stockAfter = await MedicineStock.findById(stock._id);

    assert.equal(stockAfter.availableQuantity, 8);
    assert.equal(stockAfter.quantity, 10);

    track("transactions", { _id: transaction._id });
  });

  await t.test("7. Calculate and save GST on OTC checkout", async () => {
    const medicine = await createMedicine(
      "GST OTC Medicine",
      false,
      { hsnCode: "30049099", gstRate: 18 }
    );

    const stock = await createStock(
      medicine,
      "GST-OTC",
      10,
      60,
      118
    );

    const result = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: receptionistToken,
      body: {
        items: [{ stockId: stock._id, quantity: 1 }],
        paymentMethod: "CASH",
        amountPaid: 118,
        supplyType: "INTRA_STATE",
      },
    });

    assert.equal(result.status, 201);

    const transaction = result.body.transaction;

    assert.equal(transaction.subtotal, 118);
    assert.equal(transaction.taxableAmount, 100);
    assert.equal(transaction.cgstAmount, 9);
    assert.equal(transaction.sgstAmount, 9);
    assert.equal(transaction.igstAmount, 0);
    assert.equal(transaction.taxAmount, 18);
    assert.equal(transaction.totalAmount, 118);

    // Verify automatically generated retail invoice.
    assert.match(
      transaction.invoiceNumber,
      /^RET-\d{8}-\d{6}$/
    );
    assert.ok(transaction.invoiceIssuedAt);
    assert.ok(!Number.isNaN(
      new Date(transaction.invoiceIssuedAt).getTime()
    ));

    assert.equal(transaction.items[0].hsnCode, "30049099");
    assert.equal(transaction.items[0].gstRate, 18);
    assert.equal(transaction.items[0].taxableAmount, 100);

    const stockAfter = await MedicineStock.findById(stock._id);
    assert.equal(stockAfter.availableQuantity, 9);

    track("transactions", { _id: transaction._id });
  });

  await t.test("8. Reject prescription-only medicine in OTC checkout", async () => {
    const otcMedicine = await createMedicine("Rollback OTC", false);
    const rxMedicine = await createMedicine("Prescription Only", true);

    const otcStock = await createStock(
      otcMedicine,
      "ROLLBACK-OTC",
      10,
      60
    );

    const rxStock = await createStock(
      rxMedicine,
      "ROLLBACK-RX",
      10,
      60
    );

    const transactionCountBefore =
      await PharmacyTransaction.countDocuments({
        dispensedBy: pharmacist._id,
      });

    const result = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: pharmacistToken,
      body: {
        items: [
          { stockId: otcStock._id, quantity: 2 },
          { stockId: rxStock._id, quantity: 1 },
        ],
        paymentMethod: "CASH",
        amountPaid: 100,
      },
    });

    assert.equal(result.status, 400);
    assert.match(
      result.body.message,
      /requires a prescription/i
    );

    const otcAfter = await MedicineStock.findById(otcStock._id);
    const rxAfter = await MedicineStock.findById(rxStock._id);

    assert.equal(otcAfter.availableQuantity, 10);
    assert.equal(rxAfter.availableQuantity, 10);

    const transactionCountAfter =
      await PharmacyTransaction.countDocuments({
        dispensedBy: pharmacist._id,
      });

    assert.equal(
      transactionCountAfter,
      transactionCountBefore
    );

    console.log("Failed checkout rolled back all stock changes.");
  });

  await t.test("8. Reject duplicate items in the same OTC cart", async () => {
    const medicine = await createMedicine("Duplicate Test", false);
    const stock = await createStock(
      medicine,
      "DUPLICATE",
      10,
      60
    );

    const result = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: pharmacistToken,
      body: {
        items: [
          { stockId: stock._id, quantity: 1 },
          { stockId: stock._id, quantity: 2 },
        ],
      },
    });

    assert.equal(result.status, 400);

    const stockAfter = await MedicineStock.findById(stock._id);

    assert.equal(stockAfter.availableQuantity, 10);
  });

  await t.test("9. Reject invalid discount values", async () => {
    const medicine = await createMedicine("Discount Test", false);
    const stock = await createStock(
      medicine,
      "DISCOUNT",
      10,
      60
    );

    const result = await api("/api/pharmacy/checkout", {
      method: "POST",
      token: pharmacistToken,
      body: {
        items: [{ stockId: stock._id, quantity: 1 }],
        discountPercentage: 150,
      },
    });

    assert.equal(result.status, 400);

    const stockAfter = await MedicineStock.findById(stock._id);

    assert.equal(stockAfter.availableQuantity, 10);
  });

  await t.test("10. Receptionist can view pharmacy prescriptions", async () => {
    const result = await api("/api/pharmacy/prescriptions", {
      token: receptionistToken,
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);
    assert.ok(Array.isArray(result.body.prescriptions));
  });


  await t.test("11. Control access to pharmacy invoices", async () => {
    const pharmacistResult = await api("/api/pharmacy/invoices", {
      token: pharmacistToken,
    });

    const receptionistResult = await api("/api/pharmacy/invoices", {
      token: receptionistToken,
    });

    const doctorResult = await api("/api/pharmacy/invoices", {
      token: doctorToken,
    });

    const unauthenticatedResult = await api("/api/pharmacy/invoices");

    assert.equal(pharmacistResult.status, 200);
    assert.equal(receptionistResult.status, 200);
    assert.equal(doctorResult.status, 403);
    assert.equal(unauthenticatedResult.status, 401);

    assert.ok(Array.isArray(pharmacistResult.body.invoices));
  });

  await t.test("12. Filter, search and paginate pharmacy invoices", async () => {
    const existingInvoice = await PharmacyTransaction.findOne({
      dispensedBy: receptionist._id,
      channel: "RETAIL",
      invoiceNumber: { $exists: true, $nin: [null, ""] },
    }).lean();

    assert.ok(existingInvoice, "Expected a retail test invoice.");

    const filtered = await api(
      "/api/pharmacy/invoices?channel=RETAIL&paymentStatus=PAID&page=1&limit=1",
      { token: pharmacistToken }
    );

    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.success, true);
    assert.ok(filtered.body.invoices.length <= 1);
    assert.ok(filtered.body.total >= 1);

    for (const invoice of filtered.body.invoices) {
      assert.equal(invoice.channel, "RETAIL");
      assert.equal(invoice.paymentStatus, "PAID");
    }

    const searched = await api(
      `/api/pharmacy/invoices?search=${encodeURIComponent(existingInvoice.invoiceNumber)}`,
      { token: pharmacistToken }
    );

    assert.equal(searched.status, 200);
    assert.ok(
      searched.body.invoices.some(
        (invoice) => invoice.invoiceNumber === existingInvoice.invoiceNumber
      )
    );

    const invalidPagination = await api(
      "/api/pharmacy/invoices?page=0&limit=500",
      { token: pharmacistToken }
    );

    assert.equal(invalidPagination.status, 400);
  });

  await t.test("13. Control access to pharmacy sales reports", async () => {
    const pharmacistResult = await api(
      "/api/pharmacy/reports/sales",
      { token: pharmacistToken }
    );

    const receptionistResult = await api(
      "/api/pharmacy/reports/sales",
      { token: receptionistToken }
    );

    const doctorResult = await api(
      "/api/pharmacy/reports/sales",
      { token: doctorToken }
    );

    const unauthenticatedResult = await api(
      "/api/pharmacy/reports/sales"
    );

    assert.equal(pharmacistResult.status, 200);
    assert.equal(receptionistResult.status, 200);
    assert.equal(doctorResult.status, 403);
    assert.equal(unauthenticatedResult.status, 401);

    assert.equal(pharmacistResult.body.success, true);
    assert.ok(Array.isArray(pharmacistResult.body.report));
  });

  await t.test("14. Filter and paginate pharmacy sales reports", async () => {
    const result = await api(
      "/api/pharmacy/reports/sales?page=1&limit=1",
      { token: pharmacistToken }
    );

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);

    assert.ok(Array.isArray(result.body.report));
    assert.ok(result.body.report.length >= 0);

    assert.ok(result.body.pagination);
    assert.equal(result.body.pagination.currentPage, 1);
    assert.equal(result.body.pagination.pageSize, 1);

    const invalidPage = await api(
      "/api/pharmacy/reports/sales?page=0&limit=500",
      { token: pharmacistToken }
    );

    assert.equal(invalidPage.status, 400);
    assert.equal(invalidPage.body.success, false);
  });

  await t.test(
    "15. Calculate sales revenue when item totalPrice is zero",
    async () => {
      const medicine = await createMedicine(
        "Zero Total Revenue Medicine",
        false
      );

      const stock = await createStock(
        medicine,
        "ZERO-TOTAL",
        10,
        30,
        12
      );

      const transactionId = `ZERO-TOTAL-${runId}`;

      track(
        "transactions",
        await PharmacyTransaction.create({
          transactionId,
          saleType: "OTC",
          channel: "RETAIL",
          dispensedBy: receptionist._id,
          items: [
            {
              medicineId: medicine._id,
              stockId: stock._id,
              medicineName: medicine.name,
              batchNumber: stock.batchNumber,
              quantity: 2,
              unitPrice: 12,
              purchasePrice: 5,
              totalPrice: 0,
            },
          ],
          totalAmount: 0,
          paymentMethod: "CASH",
          paymentStatus: "PAID",
          dispensingStatus: "DISPENSED",
          dispensedAt: new Date(),
        })
      );

      const result = await api(
        `/api/pharmacy/reports/sales?search=${transactionId}`,
        { token: pharmacistToken }
      );

      assert.equal(result.status, 200);
      assert.equal(result.body.success, true);

      assert.equal(result.body.report.length, 1);
      assert.equal(result.body.report[0].revenue, 24);
      assert.equal(result.body.totals.totalRevenue, 24);
      assert.equal(result.body.totals.totalItemsSold, 2);
    }
  );

  console.log("\nPharmacy integration tests completed.");
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (mongoose.connection.readyState === 1) {
    // Remove only records created by this test run.
    for (const [collection, model] of [
      ["transactions", PharmacyTransaction],
      ["prescriptions", Prescription],
      ["stocks", MedicineStock],
      ["medicines", Medicine],
      ["doctors", Doctor],
      ["patients", Patient],
      ["users", User],
      ["departments", Department],
    ]) {
      const ids = created[collection];

      if (ids.length) {
        await model.deleteMany({ _id: { $in: ids } });
      }
    }

    await mongoose.disconnect();
  }
});
