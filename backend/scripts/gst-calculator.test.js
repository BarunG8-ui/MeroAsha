const test = require("node:test");
const assert = require("node:assert/strict");

const { calculateGST } = require("../src/utils/gstCalculator");

test("GST-inclusive intra-state calculation", () => {
  const result = calculateGST({
    amount: 118,
    gstRate: 18,
    gstInclusive: true,
    supplyType: "INTRA_STATE",
  });

  assert.deepEqual(result, {
    taxableAmount: 100,
    cgstAmount: 9,
    sgstAmount: 9,
    igstAmount: 0,
    taxAmount: 18,
    totalAmount: 118,
  });
});

test("GST-inclusive inter-state calculation", () => {
  const result = calculateGST({
    amount: 118,
    gstRate: 18,
    gstInclusive: true,
    supplyType: "INTER_STATE",
  });

  assert.equal(result.taxableAmount, 100);
  assert.equal(result.igstAmount, 18);
  assert.equal(result.cgstAmount, 0);
  assert.equal(result.sgstAmount, 0);
});

test("GST-exclusive calculation", () => {
  const result = calculateGST({
    amount: 100,
    gstRate: 18,
    gstInclusive: false,
    supplyType: "INTRA_STATE",
  });

  assert.equal(result.taxableAmount, 100);
  assert.equal(result.taxAmount, 18);
  assert.equal(result.totalAmount, 118);
});

test("Discount is applied before GST", () => {
  const result = calculateGST({
    amount: 118,
    gstRate: 18,
    discountAmount: 10,
    gstInclusive: true,
    supplyType: "INTRA_STATE",
  });

  assert.equal(result.totalAmount, 108);
  assert.equal(result.taxableAmount, 91.53);
  assert.equal(result.taxAmount, 16.47);
});

test("Invalid GST rate is rejected", () => {
  assert.throws(() => calculateGST({
    amount: 100,
    gstRate: 120,
  }), /Invalid GST calculation input/);
});

test("Invalid supply type is rejected", () => {
  assert.throws(() => calculateGST({
    amount: 100,
    gstRate: 18,
    supplyType: "INVALID",
  }), /Invalid supply type/);
});
