require("dotenv").config({
  path: require("path").join(__dirname, "..", ".env"),
});

process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const TEST_DB = "meroasha_purchase_test";

const User = require("../src/models/User");
const Supplier = require("../src/models/Supplier");
const Medicine = require("../src/models/Medicine");
const MedicineStock = require("../src/models/MedicineStock");
const PurchaseOrder = require("../src/models/PurchaseOrder");

const app = require("../src/app");

let server;
let baseUrl;
let pharmacist;
let supplier;
let medicine;
let orderId;
let stockId;

const created = {
  users: [],
  suppliers: [],
  medicines: [],
  stocks: [],
  orders: [],
};

const runId = Date.now().toString();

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

  return {
    status: response.status,
    body,
  };
}

test("MeroAsha Purchase Order Integration Tests", async (t) => {
  assert.ok(process.env.MONGODB_URI, "MONGODB_URI is missing");
  assert.ok(process.env.JWT_SECRET, "JWT_SECRET is missing");

  const uri = new URL(process.env.MONGODB_URI);

  assert.ok(
    ["127.0.0.1", "localhost", "::1"].includes(uri.hostname),
    "Safety stop: tests only allow local MongoDB"
  );

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: TEST_DB,
    serverSelectionTimeoutMS: 5000,
  });

  assert.equal(mongoose.connection.name, TEST_DB);

  console.log(`\nConnected safely to ${TEST_DB}`);

  await Promise.all([
    User.init(),
    Supplier.init(),
    Medicine.init(),
    MedicineStock.init(),
    PurchaseOrder.init(),
  ]);

  pharmacist = await User.create({
    name: "Purchase Test Pharmacist",
    email: `purchase-pharmacist-${runId}@test.local`,
    passwordHash: "integration-test-only",
    role: "PHARMACIST",
  });
  created.users.push(pharmacist._id);

  supplier = await Supplier.create({
    supplierCode: `TEST-${runId}`,
    companyName: `Purchase Test Supplier ${runId}`,
    phone: "9876543210",
    createdBy: pharmacist._id,
  });
  created.suppliers.push(supplier._id);

  medicine = await Medicine.create({
    name: `Purchase Test Medicine ${runId}`,
    genericName: "Purchase Test Generic",
    category: "TABLET",
    productCategory: "MEDICINES",
    strength: "500 mg",
    dosageForm: "Tablet",
    prescriptionRequired: false,
    unitPrice: 8,
    active: true,
  });
  created.medicines.push(medicine._id);

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const pharmacistToken = tokenFor(pharmacist);

  await t.test("1. Reject unauthenticated purchase requests", async () => {
    const result = await api("/api/purchase-orders");

    assert.equal(result.status, 401);
  });

  await t.test("2. Create a purchase order", async () => {
    const result = await api("/api/purchase-orders", {
      method: "POST",
      token: pharmacistToken,
      body: {
        supplierId: supplier._id,
        items: [
          {
            medicineId: medicine._id,
            orderedQuantity: 10,
            purchasePrice: 5,
            sellingPrice: 8,
          },
        ],
        notes: "Purchase integration test",
      },
    });

    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);

    const order = result.body.purchaseOrder;

    assert.ok(order._id);
    assert.equal(order.status, "DRAFT");
    assert.equal(order.items.length, 1);
    assert.equal(order.subtotal, 50);

    orderId = order._id;
    created.orders.push(orderId);

    console.log("Purchase order created successfully.");
  });

  await t.test("3. Place the purchase order", async () => {
    const result = await api(
      `/api/purchase-orders/${orderId}/place`,
      {
        method: "PATCH",
        token: pharmacistToken,
      }
    );

    assert.equal(result.status, 200);
    assert.equal(result.body.purchaseOrder.status, "ORDERED");
  });

  await t.test("4. Receive the first partial delivery", async () => {
    const order = await PurchaseOrder.findById(orderId);
    const itemId = order.items[0]._id;

    const expiryDate = new Date();
    expiryDate.setFullYear(expiryDate.getFullYear() + 2);

    const result = await api(
      `/api/purchase-orders/${orderId}/receive`,
      {
        method: "POST",
        token: pharmacistToken,
        body: {
          items: [
            {
              itemId,
              receivedQuantity: 4,
              batchNumber: `PURCHASE-BATCH-${runId}`,
              expiryDate: expiryDate.toISOString(),
            },
          ],
        },
      }
    );

    assert.equal(result.status, 200);
    assert.equal(
      result.body.purchaseOrder.status,
      "PARTIALLY_RECEIVED"
    );

    const savedOrder = await PurchaseOrder.findById(orderId);
    assert.equal(savedOrder.items[0].receivedQuantity, 4);

    stockId = savedOrder.items[0].stockId;
    assert.ok(stockId);

    created.stocks.push(stockId);

    const stock = await MedicineStock.findById(stockId);

    assert.equal(stock.quantity, 4);
    assert.equal(stock.availableQuantity, 4);

    console.log("Partial delivery added 4 units to inventory.");
  });

  await t.test("5. Reject excess receiving without changing stock", async () => {
    const order = await PurchaseOrder.findById(orderId);
    const itemId = order.items[0]._id;

    const result = await api(
      `/api/purchase-orders/${orderId}/receive`,
      {
        method: "POST",
        token: pharmacistToken,
        body: {
          items: [
            {
              itemId,
              receivedQuantity: 7,
              batchNumber: `PURCHASE-BATCH-${runId}`,
              expiryDate: order.items[0].expiryDate,
            },
          ],
        },
      }
    );

    assert.equal(result.status, 400);

    const savedOrder = await PurchaseOrder.findById(orderId);
    const stock = await MedicineStock.findById(stockId);

    assert.equal(savedOrder.items[0].receivedQuantity, 4);
    assert.equal(stock.quantity, 4);
    assert.equal(stock.availableQuantity, 4);

    console.log("Excess receiving rejected; inventory unchanged.");
  });

  await t.test("6. Receive the remaining delivery", async () => {
    const order = await PurchaseOrder.findById(orderId);
    const itemId = order.items[0]._id;

    const result = await api(
      `/api/purchase-orders/${orderId}/receive`,
      {
        method: "POST",
        token: pharmacistToken,
        body: {
          items: [
            {
              itemId,
              receivedQuantity: 6,
              batchNumber: `PURCHASE-BATCH-${runId}`,
              expiryDate: order.items[0].expiryDate,
            },
          ],
        },
      }
    );

    assert.equal(result.status, 200);
    assert.equal(result.body.purchaseOrder.status, "RECEIVED");

    const savedOrder = await PurchaseOrder.findById(orderId);
    const stock = await MedicineStock.findById(stockId);

    assert.equal(savedOrder.items[0].receivedQuantity, 10);
    assert.equal(String(savedOrder.items[0].stockId), String(stockId));

    assert.equal(stock.quantity, 10);
    assert.equal(stock.availableQuantity, 10);

    console.log("Remaining 6 units received into the same batch.");
  });

  await t.test("7. Reject receiving after order completion", async () => {
    const order = await PurchaseOrder.findById(orderId);

    const result = await api(
      `/api/purchase-orders/${orderId}/receive`,
      {
        method: "POST",
        token: pharmacistToken,
        body: {
          items: [
            {
              itemId: order.items[0]._id,
              receivedQuantity: 1,
              batchNumber: `PURCHASE-BATCH-${runId}`,
              expiryDate: order.items[0].expiryDate,
            },
          ],
        },
      }
    );

    assert.equal(result.status, 400);

    const stock = await MedicineStock.findById(stockId);
    assert.equal(stock.quantity, 10);
    assert.equal(stock.availableQuantity, 10);

    console.log("Receiving after completion correctly rejected.");
  });

  console.log("\nPurchase order integration tests completed.");
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (mongoose.connection.readyState === 1) {
    for (const [collection, model] of [
      ["orders", PurchaseOrder],
      ["stocks", MedicineStock],
      ["medicines", Medicine],
      ["suppliers", Supplier],
      ["users", User],
    ]) {
      const ids = created[collection];

      if (ids.length) {
        await model.deleteMany({
          _id: { $in: ids },
        });
      }
    }

    await mongoose.disconnect();
  }
});
