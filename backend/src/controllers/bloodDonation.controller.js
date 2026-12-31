const BloodDonation = require("../models/BloodDonation");
const BloodInventory = require("../models/BloodInventory");
const {
  createWithUniqueBloodRecordId,
  validateDonationStatusTransition,
  validateScreeningTransition,
} = require("../utils/bloodBankWorkflow");

const createBloodDonation = async (req, res, next) => {
  try {
    const body = req.body || {};
    const {
      donorName,
      donorPhone,
      donorBloodGroup,
      componentType,
      unitsDonated,
      expiryDate,
      screeningStatus,
      donationStatus,
      remarks,
    } = body;

    if (
      !donorName ||
      !donorPhone ||
      !donorBloodGroup ||
      !componentType ||
      !unitsDonated ||
      !expiryDate
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Donor name, phone, blood group, component type, units and expiry date are required",
      });
    }

    if (
      Object.hasOwn(body, "screeningStatus") ||
      Object.hasOwn(body, "donationStatus")
    ) {
      return res.status(400).json({
        success: false,
        message: "New donations must begin in the registered and pending-screening state",
      });
    }

    const units = Number(unitsDonated);
    const expiry = new Date(expiryDate);

    if (!Number.isInteger(units) || units < 1) {
      return res.status(400).json({
        success: false,
        message: "Units donated must be a positive whole number",
      });
    }

    if (Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Expiry date must be a valid future date",
      });
    }

    const donation = await createWithUniqueBloodRecordId(
      BloodDonation,
      "donationId",
      "DON",
      {
        donorName,
        donorPhone,
        donorBloodGroup,
        componentType,
        unitsDonated: units,
        expiryDate: expiry,
        screeningStatus: "PENDING",
        donationStatus: "REGISTERED",
        collectedBy: req.user.userId,
        remarks: remarks || "",
      }
    );

    res.status(201).json({
      success: true,
      message: "Blood donation registered successfully",
      donation,
    });
  } catch (error) {
    next(error);
  }
};

const getBloodDonations = async (req, res, next) => {
  try {
    const donations = await BloodDonation.find()
      .populate("collectedBy", "name email role")
      .sort({ donationDate: -1 });

    res.status(200).json({
      success: true,
      count: donations.length,
      donations,
    });
  } catch (error) {
    next(error);
  }
};

const getBloodDonationById = async (req, res, next) => {
  try {
    const donation = await BloodDonation.findById(req.params.id)
      .populate("collectedBy", "name email role");

    if (!donation) {
      return res.status(404).json({
        success: false,
        message: "Blood donation not found",
      });
    }

    res.status(200).json({
      success: true,
      donation,
    });
  } catch (error) {
    next(error);
  }
};

const updateBloodDonationStatus = async (req, res, next) => {
  try {
    const {
      screeningStatus,
      donationStatus,
    } = req.body;

    const donation = await BloodDonation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({
        success: false,
        message: "Blood donation not found",
      });
    }

    if (["ACCEPTED", "REJECTED", "USED", "EXPIRED"].includes(donation.donationStatus)) {
      return res.status(409).json({
        success: false,
        message: "This donation is in a terminal state and cannot be changed",
      });
    }

    if (screeningStatus === undefined && donationStatus === undefined) {
      return res.status(400).json({
        success: false,
        message: "A screening status or donation status is required",
      });
    }

    const nextScreeningStatus = screeningStatus ?? donation.screeningStatus;
    const nextDonationStatus =
      donationStatus ??
      (nextScreeningStatus === "FAILED"
        ? "REJECTED"
        : nextScreeningStatus === "PASSED" &&
            donation.donationStatus === "REGISTERED"
          ? "SCREENING"
          : donation.donationStatus);
    const shouldUpdateDonationStatus =
      donationStatus !== undefined ||
      (screeningStatus !== undefined &&
        ["FAILED", "PASSED"].includes(nextScreeningStatus));

    if (
      nextScreeningStatus === "FAILED" &&
      nextDonationStatus !== "REJECTED"
    ) {
      return res.status(400).json({
        success: false,
        message: "A donation that failed screening must be rejected",
      });
    }

    if (
      nextScreeningStatus === "PASSED" &&
      !["SCREENING", "REJECTED"].includes(nextDonationStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "A passed donation must move to screening or rejection",
      });
    }
    const screeningTransitionError =
      screeningStatus === undefined
        ? null
        : validateScreeningTransition(
            donation.screeningStatus,
            nextScreeningStatus
          );
    const donationTransitionError =
      !shouldUpdateDonationStatus
        ? null
        : validateDonationStatusTransition(
            donation.donationStatus,
            nextDonationStatus,
            nextScreeningStatus
          );

    if (screeningTransitionError || donationTransitionError) {
      return res.status(400).json({
        success: false,
        message: screeningTransitionError || donationTransitionError,
      });
    }

    if (screeningStatus !== undefined) {
      donation.screeningStatus = nextScreeningStatus;
    }

    if (shouldUpdateDonationStatus) {
      donation.donationStatus = nextDonationStatus;
    }

    await donation.save();

    res.status(200).json({
      success: true,
      message: "Blood donation status updated successfully",
      donation,
    });
  } catch (error) {
    next(error);
  }
};

const acceptBloodDonation = async (req, res, next) => {
  try {
    const donation = await BloodDonation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({
        success: false,
        message: "Blood donation not found",
      });
    }

    if (donation.screeningStatus !== "PASSED") {
      return res.status(400).json({
        success: false,
        message:
          "Donation must pass screening before it can be accepted",
      });
    }

    if (donation.donationStatus === "ACCEPTED") {
      return res.status(409).json({
        success: false,
        message: "This donation has already been accepted",
      });
    }

    if (donation.donationStatus !== "SCREENING") {
      return res.status(400).json({
        success: false,
        message: "Donation must be in screening before it can be accepted",
      });
    }

    donation.donationStatus = "ACCEPTED";
    await donation.save();

    let inventory = await BloodInventory.findOne({
      bloodGroup: donation.donorBloodGroup,
      componentType: donation.componentType,
      expiryDate: donation.expiryDate,
      active: true,
    });

    if (inventory) {
      inventory.unitsAvailable += donation.unitsDonated;

      inventory.status =
        inventory.unitsAvailable <= inventory.minimumRequiredUnits
          ? "LOW_STOCK"
          : "AVAILABLE";

      inventory.lastUpdatedBy = req.user.userId;

      await inventory.save();
    } else {
      inventory = await BloodInventory.create({
        bloodGroup: donation.donorBloodGroup,
        componentType: donation.componentType,
        unitsAvailable: donation.unitsDonated,
        minimumRequiredUnits: 5,
        expiryDate: donation.expiryDate,
        storageLocation: "Blood Bank",
        status:
          donation.unitsDonated <= 5
            ? "LOW_STOCK"
            : "AVAILABLE",
        lastUpdatedBy: req.user.userId,
        active: true,
      });
    }

    res.status(200).json({
      success: true,
      message:
        "Blood donation accepted and inventory updated successfully",
      donation,
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBloodDonation,
  getBloodDonations,
  getBloodDonationById,
  updateBloodDonationStatus,
  acceptBloodDonation,
};
