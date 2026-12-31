
const mongoose = require("mongoose");

const Prescription = require("../models/Prescription");
const Medicine = require("../models/Medicine");
const MedicineStock = require("../models/MedicineStock");
const PharmacyTransaction = require("../models/PharmacyTransaction");
const { calculateGST } = require("../utils/gstCalculator");
const { getPharmacyGSTConfig } = require("../config/pharmacyGST");
const { generateInvoiceNumber } = require("../utils/invoiceGenerator");

// ============================================================
// GENERATE TRANSACTION ID
// ============================================================

const generateTransactionId = () => {
  return `PHM-${Math.floor(100000 + Math.random() * 900000)}`;
};

// ============================================================
// GET ACTIVE PRESCRIPTIONS
// ============================================================

const getActivePrescriptions = async (req, res, next) => {
  try {
    const prescriptions = await Prescription.find({
      status: {
        $in: ["ACTIVE", "PARTIALLY_DISPENSED"],
      },
    })
      .populate(
        "patientId",
        "patientId userId dateOfBirth gender bloodGroup"
      )
      .populate(
        "doctorId",
        "doctorId specialization qualification"
      )
      .populate(
        "medicines.medicineId",
        "name genericName brandName strength dosageForm prescriptionRequired active"
      )
      .sort({ prescribedAt: 1 });

    res.status(200).json({
      success: true,
      count: prescriptions.length,
      prescriptions,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// DISPENSE PRESCRIPTION
// ============================================================

const dispensePrescription = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const { prescriptionId, notes } = req.body;

    if (!prescriptionId) {
      const error = new Error("Prescription ID is required");
      error.statusCode = 400;
      throw error;
    }

    const prescription = await Prescription.findById(
      prescriptionId
    ).session(session);

    if (!prescription) {
      const error = new Error("Prescription not found");
      error.statusCode = 404;
      throw error;
    }

    if (
      !["ACTIVE", "PARTIALLY_DISPENSED"].includes(
        prescription.status
      )
    ) {
      const error = new Error(
        "This prescription cannot be dispensed"
      );
      error.statusCode = 400;
      throw error;
    }

    // Protect legacy partially dispensed prescriptions.
    // Old records did not track quantities per medicine.
    if (
      prescription.status === "PARTIALLY_DISPENSED" &&
      prescription.medicines.every(
        (item) => Number(item.dispensedQuantity || 0) === 0
      )
    ) {
      const error = new Error(
        "This older partially dispensed prescription needs quantity reconciliation before further dispensing."
      );
      error.statusCode = 409;
      throw error;
    }

    const transactionItems = [];
    let totalAmount = 0;
    const dispensingTime = new Date();

    // FEFO: First Expiry, First Out.
    // Allocate each prescribed medicine across eligible batches.
    for (const prescribedMedicine of prescription.medicines) {
      const prescribedQuantity = Number(prescribedMedicine.quantity);
      const alreadyDispensed = Number(
        prescribedMedicine.dispensedQuantity || 0
      );
      const remainingQuantity = prescribedQuantity - alreadyDispensed;

      if (remainingQuantity <= 0) {
        continue;
      }

      const batches = await MedicineStock.find({
        medicineId: prescribedMedicine.medicineId,
        active: true,
        availableQuantity: { $gt: 0 },
        expiryDate: { $gt: dispensingTime },
      })
        .sort({ expiryDate: 1, receivedDate: 1, _id: 1 })
        .session(session);

      const availableTotal = batches.reduce(
        (sum, batch) => sum + Number(batch.availableQuantity || 0),
        0
      );

      if (availableTotal <= 0) {
        const error = new Error(
          `No available stock for ${prescribedMedicine.medicineName}`
        );
        error.statusCode = 400;
        throw error;
      }

      // Dispense available stock, even if it is less than the
      // remaining prescribed quantity.
      let quantityToAllocate = Math.min(
        remainingQuantity,
        availableTotal
      );

      const originalAllocation = quantityToAllocate;

      for (const batch of batches) {
        if (quantityToAllocate <= 0) break;

        const allocation = Math.min(
          quantityToAllocate,
          Number(batch.availableQuantity)
        );

        const unitPrice = Number(batch.sellingPrice);

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          const error = new Error(
            `Invalid selling price for ${prescribedMedicine.medicineName}`
          );
          error.statusCode = 400;
          throw error;
        }

        const updatedStock = await MedicineStock.updateOne(
          {
            _id: batch._id,
            active: true,
            availableQuantity: { $gte: allocation },
            expiryDate: { $gt: dispensingTime },
          },
          {
            $inc: {
              availableQuantity: -allocation,
            },
          },
          { session }
        );

        if (updatedStock.modifiedCount !== 1) {
          const error = new Error(
            `Stock changed while dispensing ${prescribedMedicine.medicineName}`
          );
          error.statusCode = 409;
          throw error;
        }

        await MedicineStock.updateOne(
          {
            _id: batch._id,
            availableQuantity: 0,
          },
          {
            $set: { active: false },
          },
          { session }
        );

        const lineTotal = Number(
          (unitPrice * allocation).toFixed(2)
        );

        transactionItems.push({
          medicineId: prescribedMedicine.medicineId,
          stockId: batch._id,
          medicineName: prescribedMedicine.medicineName,
          batchNumber: batch.batchNumber,
          quantity: allocation,
          unitPrice,
          purchasePrice: Number(batch.purchasePrice),
          totalPrice: lineTotal,
        });

        totalAmount += lineTotal;
        quantityToAllocate -= allocation;
      }

      prescribedMedicine.dispensedQuantity =
        alreadyDispensed + originalAllocation;
    }

    if (transactionItems.length === 0) {
      const error = new Error(
        "There is no remaining quantity to dispense."
      );
      error.statusCode = 400;
      throw error;
    }

    totalAmount = Number(totalAmount.toFixed(2));

    const fullyDispensed = prescription.medicines.every(
      (item) =>
        Number(item.dispensedQuantity || 0) >= Number(item.quantity)
    );

    const invoiceIssuedAt = new Date();
    const invoiceNumber = await generateInvoiceNumber({
      channel: "HOSPITAL",
      session,
      date: invoiceIssuedAt,
    });

    const [transaction] = await PharmacyTransaction.create(
      [
        {
          transactionId: generateTransactionId(),
          invoiceNumber,
          invoiceIssuedAt,
          channel: "HOSPITAL",
          saleType: "PRESCRIPTION",
          prescriptionId: prescription._id,
          patientId: prescription.patientId,
          dispensedBy: req.user.userId,
          items: transactionItems,
          subtotal: totalAmount,
          totalAmount,
          paymentStatus: "PENDING",
          dispensingStatus: fullyDispensed ? "DISPENSED" : "PARTIALLY_DISPENSED",
          notes: notes || "",
          dispensedAt: new Date(),
        },
      ],
      { session }
    );

    prescription.status = fullyDispensed
      ? "DISPENSED"
      : "PARTIALLY_DISPENSED";

    prescription.dispensedAt = fullyDispensed
      ? dispensingTime
      : null;

    await prescription.save({ session });

    await session.commitTransaction();

    const populatedTransaction =
      await PharmacyTransaction.findById(transaction._id)
        .populate("prescriptionId", "prescriptionId status")
        .populate("patientId", "patientId userId")
        .populate("dispensedBy", "name email role");

    res.status(201).json({
      success: true,
      message: fullyDispensed
        ? "Prescription fully dispensed successfully"
        : "Prescription partially dispensed successfully",
      transaction: populatedTransaction,
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

// ============================================================
// OTC POINT OF SALE CHECKOUT
// ============================================================

const checkoutOTC = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      items,
      discountPercentage = 0,
      paymentMethod = "CASH",
      amountPaid = 0,
      notes = "",
      supplyType = "INTRA_STATE",
    } = req.body;

    // Validate cart
    if (!Array.isArray(items) || items.length === 0) {
      const error = new Error(
        "At least one medicine is required"
      );
      error.statusCode = 400;
      throw error;
    }

    const discount = Number(discountPercentage);
    const paid = Number(amountPaid);

    if (
      !Number.isFinite(discount) ||
      discount < 0 ||
      discount > 100
    ) {
      const error = new Error(
        "Discount must be between 0 and 100"
      );
      error.statusCode = 400;
      throw error;
    }

    if (!Number.isFinite(paid) || paid < 0) {
      const error = new Error("Invalid amount paid");
      error.statusCode = 400;
      throw error;
    }

    if (!["CASH", "UPI", "CARD"].includes(paymentMethod)) {
      const error = new Error("Invalid payment method");
      error.statusCode = 400;
      throw error;
    }

    if (!["INTRA_STATE", "INTER_STATE"].includes(supplyType)) {
      const error = new Error("Invalid GST supply type");
      error.statusCode = 400;
      throw error;
    }

    const gstConfig = getPharmacyGSTConfig();

    const stockIds = new Set();
    const transactionItems = [];
    let subtotal = 0;

    // Process each cart item
    for (const item of items) {
      const { stockId } = item;
      const quantity = Number(item.quantity);

      if (
        !stockId ||
        !mongoose.Types.ObjectId.isValid(stockId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        stockIds.has(String(stockId))
      ) {
        const error = new Error(
          "Invalid or duplicate medicine item in cart"
        );
        error.statusCode = 400;
        throw error;
      }

      stockIds.add(String(stockId));

      // Find valid, unexpired stock
      const stock = await MedicineStock.findOne({
        _id: stockId,
        active: true,
        availableQuantity: {
          $gte: quantity,
        },
        expiryDate: {
          $gt: new Date(),
        },
      }).session(session);

      if (!stock) {
        const error = new Error(
          "Stock is unavailable, expired, or insufficient"
        );
        error.statusCode = 400;
        throw error;
      }

      // Verify medicine
      const medicine = await Medicine.findOne({
        _id: stock.medicineId,
        active: true,
      }).session(session);

      if (!medicine) {
        const error = new Error(
          "Medicine is inactive or unavailable"
        );
        error.statusCode = 400;
        throw error;
      }

      if (medicine.prescriptionRequired) {
        const error = new Error(
          `${medicine.name} requires a prescription and cannot be sold as OTC`
        );
        error.statusCode = 400;
        throw error;
      }

      const unitPrice = Number(stock.sellingPrice);

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        const error = new Error(
          "Invalid medicine selling price"
        );
        error.statusCode = 400;
        throw error;
      }

      const lineTotal = Number(
        (unitPrice * quantity).toFixed(2)
      );

      // Deduct stock atomically
      const updatedStock = await MedicineStock.updateOne(
        {
          _id: stock._id,
          active: true,
          availableQuantity: {
            $gte: quantity,
          },
          expiryDate: {
            $gt: new Date(),
          },
        },
        {
          $inc: {
            availableQuantity: -quantity,
          },
        },
        { session }
      );

      if (updatedStock.modifiedCount !== 1) {
        const error = new Error(
          `Insufficient stock for ${medicine.name}`
        );
        error.statusCode = 400;
        throw error;
      }

      // Deactivate batch when empty
      await MedicineStock.updateOne(
        {
          _id: stock._id,
          availableQuantity: 0,
        },
        {
          $set: { active: false },
        },
        { session }
      );

      transactionItems.push({
        medicineId: medicine._id,
        stockId: stock._id,
        medicineName: `${medicine.name} ${medicine.strength || ""}`.trim(),
        batchNumber: stock.batchNumber,
        quantity,
        unitPrice,
        purchasePrice: Number(stock.purchasePrice),
        totalPrice: lineTotal,
        hsnCode: medicine.hsnCode || "",
        gstRate: Number(medicine.gstRate || 0),
      });

      subtotal += lineTotal;
    }

    // Calculate final bill on backend
    subtotal = Number(subtotal.toFixed(2));

    const discountAmount = Number(
      ((subtotal * discount) / 100).toFixed(2)
    );

    // Allocate the bill discount proportionally across items.
    let allocatedDiscount = 0;

    let taxableAmount = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    let taxAmount = 0;
    let totalAmount = 0;

    transactionItems.forEach((item, index) => {
      const itemDiscount =
        index === transactionItems.length - 1
          ? Number((discountAmount - allocatedDiscount).toFixed(2))
          : Number(
              ((discountAmount * item.totalPrice) / subtotal).toFixed(2)
            );

      allocatedDiscount = Number(
        (allocatedDiscount + itemDiscount).toFixed(2)
      );

      const gst = calculateGST({
        amount: item.totalPrice,
        gstRate: item.gstRate,
        discountAmount: itemDiscount,
        gstInclusive: gstConfig.gstInclusive,
        supplyType,
      });

      item.taxableAmount = gst.taxableAmount;
      item.cgstAmount = gst.cgstAmount;
      item.sgstAmount = gst.sgstAmount;
      item.igstAmount = gst.igstAmount;
      item.taxAmount = gst.taxAmount;

      taxableAmount += gst.taxableAmount;
      cgstAmount += gst.cgstAmount;
      sgstAmount += gst.sgstAmount;
      igstAmount += gst.igstAmount;
      taxAmount += gst.taxAmount;
      totalAmount += gst.totalAmount;
    });

    taxableAmount = Number(taxableAmount.toFixed(2));
    cgstAmount = Number(cgstAmount.toFixed(2));
    sgstAmount = Number(sgstAmount.toFixed(2));
    igstAmount = Number(igstAmount.toFixed(2));
    taxAmount = Number(taxAmount.toFixed(2));
    totalAmount = Number(totalAmount.toFixed(2));

    const changeDue = Number(
      Math.max(0, paid - totalAmount).toFixed(2)
    );

    let paymentStatus = "PENDING";

    if (paid >= totalAmount) {
      paymentStatus = "PAID";
    } else if (paid > 0) {
      paymentStatus = "PARTIALLY_PAID";
    }

    // Generate retail invoice number inside the checkout transaction.
    const invoiceIssuedAt = new Date();
    const invoiceNumber = await generateInvoiceNumber({
      channel: "RETAIL",
      session,
      date: invoiceIssuedAt,
    });

    // Create OTC transaction
    const [transaction] = await PharmacyTransaction.create(
      [
        {
          transactionId: generateTransactionId(),
          invoiceNumber,
          invoiceIssuedAt,
          channel: "RETAIL",
          saleType: "OTC",
          patientId: null,
          dispensedBy: req.user.userId,
          items: transactionItems,
          subtotal,
          discountPercentage: discount,
          discountAmount,
          taxableAmount,
          cgstAmount,
          sgstAmount,
          igstAmount,
          taxAmount,
          totalAmount,
          paymentMethod,
          amountPaid: paid,
          changeDue,
          paymentStatus,
          dispensingStatus: "DISPENSED",
          notes,
          dispensedAt: new Date(),
        },
      ],
      { session }
    );

    await session.commitTransaction();

    res.status(201).json({
      success: true,
      message: "OTC sale completed successfully",
      transaction,
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};


// ============================================================
// PHARMACY INVOICE LIST
// ============================================================

const getPharmacyInvoices = async (req, res, next) => {
  try {
    const {
      search = "",
      channel,
      paymentStatus,
      dateFrom,
      dateTo,
      page = "1",
      limit = "20",
    } = req.query;

    const pageNumber = Number.parseInt(page, 10);
    const limitNumber = Number.parseInt(limit, 10);

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isInteger(limitNumber) ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination. Page must be positive and limit must be between 1 and 100.",
      });
    }

    const filter = {
      invoiceNumber: { $exists: true, $nin: [null, ""] },
    };

    if (channel) {
      if (!["HOSPITAL", "RETAIL"].includes(channel.toUpperCase())) {
        return res.status(400).json({
          success: false,
          message: "Channel must be HOSPITAL or RETAIL.",
        });
      }
      filter.channel = channel.toUpperCase();
    }

    if (paymentStatus) {
      const allowedStatuses = [
        "PENDING",
        "PAID",
        "PARTIALLY_PAID",
        "CANCELLED",
      ];

      if (!allowedStatuses.includes(paymentStatus.toUpperCase())) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment status.",
        });
      }

      filter.paymentStatus = paymentStatus.toUpperCase();
    }

    if (dateFrom || dateTo) {
      filter.invoiceIssuedAt = {};

      if (dateFrom) {
        const from = new Date(dateFrom);
        if (Number.isNaN(from.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid dateFrom value.",
          });
        }
        filter.invoiceIssuedAt.$gte = from;
      }

      if (dateTo) {
        const to = new Date(dateTo);
        if (Number.isNaN(to.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid dateTo value.",
          });
        }
        to.setHours(23, 59, 59, 999);
        filter.invoiceIssuedAt.$lte = to;
      }
    }

    const searchText = String(search).trim();

    if (searchText) {
      const escaped = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchRegex = new RegExp(escaped, "i");

      filter.$or = [
        { invoiceNumber: searchRegex },
        { transactionId: searchRegex },
        { "customer.name": searchRegex },
        { "items.medicineName": searchRegex },
      ];
    }

    const skip = (pageNumber - 1) * limitNumber;

    const [invoices, total] = await Promise.all([
      PharmacyTransaction.find(filter)
        .populate("dispensedBy", "name email role")
        .populate("patientId", "patientId")
        .populate("prescriptionId", "prescriptionId status")
        .sort({ invoiceIssuedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      PharmacyTransaction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: invoices.length,
      total,
      page: pageNumber,
      limit: limitNumber,
      totalPages: Math.ceil(total / limitNumber),
      invoices,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET PHARMACY TRANSACTION BY ID
// ============================================================

const getPharmacyTransactionById = async (
  req,
  res,
  next
) => {
  try {
    const transaction =
      await PharmacyTransaction.findById(req.params.id)
        .populate("prescriptionId", "prescriptionId status")
        .populate("patientId", "patientId userId")
        .populate("dispensedBy", "name email role");

    if (!transaction) {
      return res.status(404).json({
        success: false,
        message: "Pharmacy transaction not found",
      });
    }

    res.status(200).json({
      success: true,
      transaction,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// PATIENT PHARMACY HISTORY
// ============================================================

const getMyPharmacyHistory = async (
  req,
  res,
  next
) => {
  try {
    const Patient = require("../models/Patient");

    const patient = await Patient.findOne({
      userId: req.user.userId,
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const transactions =
      await PharmacyTransaction.find({
        patientId: patient._id,
      })
        .populate("prescriptionId", "prescriptionId status")
        .populate("dispensedBy", "name role")
        .sort({ dispensedAt: -1 });

    res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  getPharmacyInvoices,
  getActivePrescriptions,
  dispensePrescription,
  checkoutOTC,
  getPharmacyTransactionById,
  getMyPharmacyHistory,
};
