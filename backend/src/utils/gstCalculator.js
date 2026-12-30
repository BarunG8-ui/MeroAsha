const roundMoney = (value) =>
  Number(Number(value).toFixed(2));

const calculateGST = ({
  amount,
  gstRate = 0,
  discountAmount = 0,
  gstInclusive = true,
  supplyType = "INTRA_STATE",
}) => {
  const price = Number(amount);
  const rate = Number(gstRate);
  const discount = Number(discountAmount);

  if (
    !Number.isFinite(price) || price < 0 ||
    !Number.isFinite(rate) || rate < 0 || rate > 100 ||
    !Number.isFinite(discount) || discount < 0 || discount > price
  ) {
    throw new Error("Invalid GST calculation input");
  }

  if (!["INTRA_STATE", "INTER_STATE"].includes(supplyType)) {
    throw new Error("Invalid supply type");
  }

  const discountedAmount = roundMoney(price - discount);

  const taxableAmount = gstInclusive
    ? roundMoney(discountedAmount / (1 + rate / 100))
    : discountedAmount;

  const taxAmount = roundMoney(
    gstInclusive
      ? discountedAmount - taxableAmount
      : taxableAmount * rate / 100
  );

  const cgstAmount = supplyType === "INTRA_STATE"
    ? roundMoney(taxAmount / 2)
    : 0;

  const sgstAmount = supplyType === "INTRA_STATE"
    ? roundMoney(taxAmount - cgstAmount)
    : 0;

  const igstAmount = supplyType === "INTER_STATE"
    ? taxAmount
    : 0;

  return {
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxAmount,
    totalAmount: gstInclusive
      ? discountedAmount
      : roundMoney(taxableAmount + taxAmount),
  };
};

module.exports = { calculateGST };
