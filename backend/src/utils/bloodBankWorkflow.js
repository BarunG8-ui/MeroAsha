const { randomUUID } = require("node:crypto");
const InvoiceCounter = require("../models/InvoiceCounter");

const createBloodRecordId = (prefix) =>
  `${prefix}-${randomUUID().replaceAll("-", "").toUpperCase()}`;

const createWithSequentialBloodRequestId = async (
  Model,
  field,
  document,
  maxAttempts = 5
) => {
  const year = new Date().getFullYear();
  const counterKey = `blood-request-${year}`;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const counter = await InvoiceCounter.findOneAndUpdate(
        { counterKey },
        { $inc: { sequence: 1 } },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
        }
      );

      const requestId = `BR-${year}-${String(counter.sequence).padStart(5, "0")}`;

      return await Model.create({
        ...document,
        [field]: requestId,
      });
    } catch (error) {
      const duplicateField =
        error.code === 11000 &&
        (error.keyPattern?.[field] ||
          error.keyValue?.[field] !== undefined);

      const counterCreationRace =
        error.code === 11000 &&
        (error.keyPattern?.counterKey ||
          error.keyValue?.counterKey !== undefined);

      if (
        (!duplicateField && !counterCreationRace) ||
        attempt === maxAttempts - 1
      ) {
        throw error;
      }
    }
  }
};

const createWithUniqueBloodRecordId = async (
  Model,
  field,
  prefix,
  document,
  maxAttempts = 3
) => {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await Model.create({
        ...document,
        [field]: createBloodRecordId(prefix),
      });
    } catch (error) {
      const duplicateField =
        error.code === 11000 &&
        (error.keyPattern?.[field] || error.keyValue?.[field] !== undefined);

      if (!duplicateField || attempt === maxAttempts - 1) {
        throw error;
      }
    }
  }
};

const REQUEST_TRANSITIONS = {
  REQUESTED: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: [
    "PARTIALLY_FULFILLED",
    "FULFILLED",
    "REJECTED",
    "CANCELLED",
  ],
  PARTIALLY_FULFILLED: ["FULFILLED"],
  FULFILLED: [],
  REJECTED: [],
  CANCELLED: [],
};

const validateRequestStatusTransition = (
  currentStatus,
  nextStatus,
  issuedUnits,
  requiredUnits
) => {
  if (!Object.hasOwn(REQUEST_TRANSITIONS, nextStatus)) {
    return "Invalid blood request status";
  }

  if (
    nextStatus !== currentStatus &&
    !REQUEST_TRANSITIONS[currentStatus]?.includes(nextStatus)
  ) {
    return `Blood request cannot transition from ${currentStatus} to ${nextStatus}`;
  }

  if (nextStatus === "PARTIALLY_FULFILLED" &&
      !(issuedUnits > 0 && issuedUnits < requiredUnits)) {
    return "A request can be partially fulfilled only when issued units are greater than zero and below the requested amount";
  }

  if (nextStatus === "FULFILLED" && issuedUnits < requiredUnits) {
    return "A request cannot be fulfilled until its issued units meet the requested amount";
  }

  return null;
};

const DONATION_TRANSITIONS = {
  REGISTERED: ["SCREENING", "REJECTED"],
  SCREENING: ["REJECTED"],
  ACCEPTED: [],
  REJECTED: [],
  USED: [],
  EXPIRED: [],
};

const validateDonationStatusTransition = (
  currentStatus,
  nextStatus,
  screeningStatus
) => {
  if (!Object.hasOwn(DONATION_TRANSITIONS, nextStatus)) {
    return "Invalid donation status";
  }

  if (nextStatus === currentStatus) return null;

  if (nextStatus === "ACCEPTED") {
    return "Use the donation acceptance action to add screened blood to inventory";
  }

  if (screeningStatus === "FAILED" && nextStatus !== "REJECTED") {
    return "A donation that failed screening must be rejected";
  }

  if (!DONATION_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    return `Donation cannot transition from ${currentStatus} to ${nextStatus}`;
  }

  return null;
};

const validateScreeningTransition = (currentStatus, nextStatus) => {
  if (!["PENDING", "PASSED", "FAILED"].includes(nextStatus)) {
    return "Invalid screening status";
  }

  if (nextStatus === currentStatus) return null;

  if (currentStatus !== "PENDING") {
    return `Screening cannot transition from ${currentStatus} to ${nextStatus}`;
  }

  return null;
};

const validateIssueCreationStatus = (status) => {
  if (status === undefined || status === "ISSUED") return null;
  return "Blood issues are created as ISSUED; cancellation is not available through this endpoint";
};

module.exports = {
  createBloodRecordId,
  createWithSequentialBloodRequestId,
  createWithUniqueBloodRecordId,
  validateRequestStatusTransition,
  validateDonationStatusTransition,
  validateScreeningTransition,
  validateIssueCreationStatus,
};
