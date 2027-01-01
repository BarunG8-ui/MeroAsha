const mongoose = require("mongoose");
const BloodDonation = require("../models/BloodDonation");
const BloodInventory = require("../models/BloodInventory");
const {
  createWithUniqueBloodRecordId,
  validateDonationStatusTransition,
  validateScreeningTransition,
} = require("../utils/bloodBankWorkflow");
const parsePagination = require("../utils/pagination");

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
    const {
      search = "",
      donorBloodGroup,
      componentType,
      screeningStatus,
      donationStatus,
    } = req.query;

    const pagination = parsePagination(req.query, {
      optional: true,
    });

    if (pagination?.error) {
      return res.status(400).json({
        success: false,
        message: pagination.error,
      });
    }

    const filter = {};

    const allowedBloodGroups = [
      "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
    ];

    const allowedComponents = [
      "WHOLE_BLOOD",
      "RED_CELLS",
      "PLASMA",
      "PLATELETS",
      "CRYOPRECIPITATE",
    ];

    const allowedScreeningStatuses = ["PENDING", "PASSED", "FAILED"];

    const allowedDonationStatuses = [
      "REGISTERED",
      "SCREENING",
      "ACCEPTED",
      "REJECTED",
      "USED",
      "EXPIRED",
    ];

    if (donorBloodGroup) {
      if (!allowedBloodGroups.includes(donorBloodGroup)) {
        return res.status(400).json({
          success: false,
          message: "Invalid donor blood group.",
        });
      }
      filter.donorBloodGroup = donorBloodGroup;
    }

    if (componentType) {
      if (!allowedComponents.includes(componentType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid component type.",
        });
      }
      filter.componentType = componentType;
    }

    if (screeningStatus) {
      if (!allowedScreeningStatuses.includes(screeningStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid screening status.",
        });
      }
      filter.screeningStatus = screeningStatus;
    }

    if (donationStatus) {
      if (!allowedDonationStatuses.includes(donationStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid donation status.",
        });
      }
      filter.donationStatus = donationStatus;
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escaped, "i");

      filter.$or = [
        { donationId: searchRegex },
        { donorName: searchRegex },
        { donorPhone: searchRegex },
      ];
    }

    let query = BloodDonation.find(filter)
      .populate("collectedBy", "name email role")
      .sort({ donationDate: -1, _id: -1 });

    if (pagination) {
      query = query
        .skip(pagination.skip)
        .limit(pagination.limit);
    }

    const [donations, total] = await Promise.all([
      query,
      BloodDonation.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: donations.length,
      total,
      ...(pagination && {
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      }),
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
  const session = await mongoose.startSession();

  let donation;
  let inventory;

  try {
    await session.withTransaction(async () => {
      // Only a screened donation can be accepted.
      donation = await BloodDonation.findOneAndUpdate(
        {
          _id: req.params.id,
          screeningStatus: "PASSED",
          donationStatus: "SCREENING",
        },
        {
          $set: {
            donationStatus: "ACCEPTED",
          },
        },
        {
          returnDocument: "after",
          session,
          runValidators: true,
        }
      );

      if (!donation) {
        const existingDonation = await BloodDonation.findById(
          req.params.id
        ).session(session);

        const error = new Error(
          !existingDonation
            ? "Blood donation not found"
            : existingDonation.donationStatus === "ACCEPTED"
              ? "This donation has already been accepted"
              : existingDonation.screeningStatus !== "PASSED"
                ? "Donation must pass screening before it can be accepted"
                : "Donation must be in screening before it can be accepted"
        );

        error.statusCode = !existingDonation
          ? 404
          : existingDonation.donationStatus === "ACCEPTED"
            ? 409
            : 400;

        throw error;
      }

      // Add donated units to the matching active inventory batch.
      inventory = await BloodInventory.findOneAndUpdate(
        {
          bloodGroup: donation.donorBloodGroup,
          componentType: donation.componentType,
          expiryDate: donation.expiryDate,
          active: true,
        },
        {
          $inc: {
            unitsAvailable: donation.unitsDonated,
          },
          $set: {
            lastUpdatedBy: req.user.userId,
          },
          $setOnInsert: {
            minimumRequiredUnits: 5,
            storageLocation: "Blood Bank",
            active: true,
          },
        },
        {
          returnDocument: "after",
          upsert: true,
          session,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

      // Update stock status using the final inventory quantity.
      inventory.status =
        inventory.unitsAvailable <= inventory.minimumRequiredUnits
          ? "LOW_STOCK"
          : "AVAILABLE";

      await inventory.save({ session });
    });

    // Transaction has committed successfully.
    // Publish events only after the database commit.
    try {
      const io = req.app.get("io");
      const bloodPublicIo = req.app.get("bloodPublicIo");
      const updatedAt = new Date().toISOString();

      if (bloodPublicIo) {
        bloodPublicIo.emit("blood:inventory_updated", {
          updatedAt,
        });
      }

      if (io) {
        const payload = {
          action: "DONATION_ACCEPTED",
          updatedAt,
          inventory: {
            id: inventory._id.toString(),
            bloodGroup: inventory.bloodGroup,
            componentType: inventory.componentType,
            unitsAvailable: inventory.unitsAvailable,
            status: inventory.status,
          },
        };

        io.to("blood-bank:staff")
          .to("admins")
          .emit("blood:inventory_internal_updated", payload);
      }
    } catch (socketError) {
      console.error(
        "Blood inventory event publishing failed:",
        socketError.message
      );
    }

    return res.status(200).json({
      success: true,
      message:
        "Blood donation accepted and inventory updated successfully",
      donation,
      inventory,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createBloodDonation,
  getBloodDonations,
  getBloodDonationById,
  updateBloodDonationStatus,
  acceptBloodDonation,
};
