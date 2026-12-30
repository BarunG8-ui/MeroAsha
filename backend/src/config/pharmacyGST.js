const getPharmacyGSTConfig = () => {
  const state = process.env.PHARMACY_GST_STATE || "";
  const inclusiveValue = process.env.PHARMACY_GST_INCLUSIVE;

  if (!["true", "false"].includes(inclusiveValue)) {
    throw new Error("PHARMACY_GST_INCLUSIVE must be true or false");
  }

  if (!state.trim()) {
    throw new Error("PHARMACY_GST_STATE is not configured");
  }

  return {
    state: state.trim(),
    gstInclusive: inclusiveValue === "true",
  };
};

module.exports = { getPharmacyGSTConfig };
