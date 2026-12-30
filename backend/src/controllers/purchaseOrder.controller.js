const mongoose = require("mongoose");

const PurchaseOrder = require("../models/PurchaseOrder");
const Supplier = require("../models/Supplier");
const Medicine = require("../models/Medicine");
const MedicineStock = require("../models/MedicineStock");

// Generate unique purchase order number
const generateOrderNumber = async () => {
  let orderNumber;

  do {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const random = Math.floor(1000 + Math.random() * 9000);

    orderNumber = `PO-${date}-${random}`;
  } while (await PurchaseOrder.exists({ orderNumber }));

  return orderNumber;
};

// Validate and prepare purchase order items
const prepareItems = async (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("At least one medicine is required");
  }

  const preparedItems = [];

  for (const item of items) {
    const {
      medicineId,
      orderedQuantity,
      purchasePrice,
      sellingPrice,
      batchNumber,
      expiryDate,
    } = item;

    if (!mongoose.Types.ObjectId.isValid(medicineId)) {
      throw new Error("Invalid medicine ID");
    }

    if (
      !Number.isInteger(Number(orderedQuantity)) ||
      Number(orderedQuantity) <= 0
    ) {
      throw new Error("Ordered quantity must be a positive integer");
    }

    if (
      !Number.isFinite(Number(purchasePrice)) ||
      Number(purchasePrice) < 0 ||
      !Number.isFinite(Number(sellingPrice)) ||
      Number(sellingPrice) < 0
    ) {
      throw new Error("Purchase price and selling price must be valid");
    }

    const medicine = await Medicine.findById(medicineId);

    if (!medicine || !medicine.active) {
      throw new Error("One or more medicines are missing or inactive");
    }

    const quantity = Number(orderedQuantity);
    const price = Number(purchasePrice);

    preparedItems.push({
      medicineId,
      medicineName: medicine.name,
      orderedQuantity: quantity,
      receivedQuantity: 0,
      batchNumber: batchNumber ? String(batchNumber).trim() : "",
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      purchasePrice: price,
      sellingPrice: Number(sellingPrice),
      lineTotal: quantity * price,
    });
  }

  return preparedItems;
};

// ============================================================
// CREATE PURCHASE ORDER
// ============================================================

const createPurchaseOrder = async (req, res, next) => {
  try {
    const { supplierId, items, notes } = req.body;

    if (!mongoose.Types.ObjectId.isValid(supplierId)) {
      return res.status(400).json({
        success: false,
        message: "Valid supplier is required",
      });
    }

    const supplier = await Supplier.findById(supplierId);

    if (!supplier || !supplier.active) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found or inactive",
      });
    }

    let preparedItems;

    try {
      preparedItems = await prepareItems(items);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    const subtotal = preparedItems.reduce(
      (total, item) => total + item.lineTotal,
      0
    );

    const order = await PurchaseOrder.create({
      orderNumber: await generateOrderNumber(),
      supplierId,
      items: preparedItems,
      subtotal,
      status: "DRAFT",
      notes: notes || "",
      createdBy: req.user.userId,
    });

    const populatedOrder = await PurchaseOrder.findById(order._id)
      .populate("supplierId", "supplierCode companyName phone email")
      .populate("items.medicineId", "name genericName brandName strength");

    res.status(201).json({
      success: true,
      message: "Purchase order created successfully",
      purchaseOrder: populatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET PURCHASE ORDERS
// ============================================================

const getPurchaseOrders = async (req, res, next) => {
  try {
    const { status, supplierId, search } = req.query;

    const filter = {};

    if (status) filter.status = status;

    if (supplierId) {
      if (!mongoose.Types.ObjectId.isValid(supplierId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid supplier ID",
        });
      }

      filter.supplierId = supplierId;
    }

    if (search) {
      filter.orderNumber = {
        $regex: search,
        $options: "i",
      };
    }

    const orders = await PurchaseOrder.find(filter)
      .populate("supplierId", "supplierCode companyName phone email")
      .populate("items.medicineId", "name genericName brandName strength")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      purchaseOrders: orders,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// GET PURCHASE ORDER BY ID
// ============================================================

const getPurchaseOrderById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase order ID",
      });
    }

    const order = await PurchaseOrder.findById(req.params.id)
      .populate("supplierId", "supplierCode companyName phone email address")
      .populate("items.medicineId", "name genericName brandName strength")
      .populate("createdBy", "name email")
      .populate("receivedBy", "name email");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found",
      });
    }

    res.status(200).json({
      success: true,
      purchaseOrder: order,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// UPDATE DRAFT PURCHASE ORDER
// ============================================================

const updatePurchaseOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found",
      });
    }

    if (order.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: "Only draft purchase orders can be edited",
      });
    }

    if (req.body.supplierId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(req.body.supplierId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid supplier ID",
        });
      }

      const supplier = await Supplier.findById(req.body.supplierId);

      if (!supplier || !supplier.active) {
        return res.status(404).json({
          success: false,
          message: "Supplier not found or inactive",
        });
      }

      order.supplierId = req.body.supplierId;
    }

    if (req.body.items !== undefined) {
      let preparedItems;

      try {
        preparedItems = await prepareItems(req.body.items);
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      order.items = preparedItems;
      order.subtotal = preparedItems.reduce(
        (total, item) => total + item.lineTotal,
        0
      );
    }

    if (req.body.notes !== undefined) {
      order.notes = req.body.notes;
    }

    await order.save();

    const updatedOrder = await PurchaseOrder.findById(order._id)
      .populate("supplierId", "supplierCode companyName phone email")
      .populate("items.medicineId", "name genericName brandName strength");

    res.status(200).json({
      success: true,
      message: "Purchase order updated successfully",
      purchaseOrder: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// PLACE PURCHASE ORDER
// ============================================================

const placePurchaseOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found",
      });
    }

    if (order.status !== "DRAFT") {
      return res.status(400).json({
        success: false,
        message: "Only draft orders can be placed",
      });
    }

    order.status = "ORDERED";
    order.orderedAt = new Date();

    await order.save();

    res.status(200).json({
      success: true,
      message: "Purchase order placed successfully",
      purchaseOrder: order,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// CANCEL PURCHASE ORDER
// ============================================================

const cancelPurchaseOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Purchase order not found",
      });
    }

    if (
      !["DRAFT", "ORDERED"].includes(order.status) ||
      order.items.some((item) => item.receivedQuantity > 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "This purchase order cannot be cancelled",
      });
    }

    order.status = "CANCELLED";
    await order.save();

    res.status(200).json({
      success: true,
      message: "Purchase order cancelled successfully",
      purchaseOrder: order,
    });
  } catch (error) {
    next(error);
  }
};


// ============================================================
// RECEIVE PURCHASE ORDER STOCK
// ============================================================

const receivePurchaseOrder = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one received item is required",
      });
    }

    await session.startTransaction();

    const order = await PurchaseOrder.findById(req.params.id).session(session);

    if (!order) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: "Purchase order not found",
      });
    }

    if (!["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status)) {
      await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: "Only ordered or partially received orders can receive stock",
      });
    }

    const supplier = await Supplier.findById(order.supplierId).session(session);

    if (!supplier) {
      throw new Error("Purchase order supplier not found");
    }

    const processedItemIds = new Set();

    for (const receipt of items) {
      const { itemId, receivedQuantity } = receipt;

      if (!mongoose.Types.ObjectId.isValid(itemId)) {
        throw new Error("Invalid purchase order item ID");
      }

      const itemKey = String(itemId);

      if (processedItemIds.has(itemKey)) {
        throw new Error("Duplicate purchase order item in receiving request");
      }

      processedItemIds.add(itemKey);

      const orderItem = order.items.id(itemId);

      if (!orderItem) {
        throw new Error("Purchase order item not found");
      }

      const quantity = Number(receivedQuantity);

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Received quantity must be a positive integer");
      }

      const remainingQuantity =
        orderItem.orderedQuantity - orderItem.receivedQuantity;

      if (quantity > remainingQuantity) {
        throw new Error(
          `Received quantity exceeds remaining quantity for ${orderItem.medicineName}`
        );
      }

      const batchNumber = String(
        receipt.batchNumber || orderItem.batchNumber || ""
      ).trim();

      const expiryDate = new Date(
        receipt.expiryDate || orderItem.expiryDate
      );

      if (!batchNumber) {
        throw new Error(
          `Batch number is required for ${orderItem.medicineName}`
        );
      }

      if (
        !receipt.expiryDate &&
        !orderItem.expiryDate
      ) {
        throw new Error(
          `Expiry date is required for ${orderItem.medicineName}`
        );
      }

      if (
        Number.isNaN(expiryDate.getTime()) ||
        expiryDate <= new Date()
      ) {
        throw new Error(
          `A valid future expiry date is required for ${orderItem.medicineName}`
        );
      }

      let stock = null;

      if (orderItem.stockId) {
        stock = await MedicineStock.findById(orderItem.stockId).session(session);

        if (
          !stock ||
          String(stock.medicineId) !== String(orderItem.medicineId) ||
          stock.batchNumber !== batchNumber
        ) {
          throw new Error("Linked inventory batch does not match this purchase item");
        }
      } else {
        stock = await MedicineStock.findOne({
          medicineId: orderItem.medicineId,
          batchNumber,
        }).session(session);
      }

      if (stock) {
        if (new Date(stock.expiryDate).getTime() !== expiryDate.getTime()) {
          throw new Error(
            `Expiry date does not match the existing ${batchNumber} batch`
          );
        }

        stock.quantity += quantity;
        stock.availableQuantity += quantity;
        stock.active = stock.availableQuantity > 0;
        stock.purchasePrice = orderItem.purchasePrice;
        stock.sellingPrice = orderItem.sellingPrice;
        stock.supplier = supplier.companyName;

        await stock.save({ session });
      } else {
        stock = new MedicineStock({
          medicineId: orderItem.medicineId,
          batchNumber,
          quantity,
          availableQuantity: quantity,
          expiryDate,
          purchasePrice: orderItem.purchasePrice,
          sellingPrice: orderItem.sellingPrice,
          supplier: supplier.companyName,
          receivedDate: new Date(),
          active: true,
        });

        await stock.save({ session });
      }

      orderItem.stockId = stock._id;
      orderItem.batchNumber = batchNumber;
      orderItem.expiryDate = expiryDate;
      orderItem.receivedQuantity += quantity;
    }

    const allReceived = order.items.every(
      (item) => item.receivedQuantity === item.orderedQuantity
    );

    order.status = allReceived ? "RECEIVED" : "PARTIALLY_RECEIVED";
    order.receivedAt = allReceived ? new Date() : null;
    order.receivedBy = req.user.userId;

    await order.save({ session });

    await session.commitTransaction();

    const updatedOrder = await PurchaseOrder.findById(order._id)
      .populate("supplierId", "supplierCode companyName phone email")
      .populate("items.medicineId", "name genericName brandName strength")
      .populate("items.stockId");

    return res.status(200).json({
      success: true,
      message: allReceived
        ? "Purchase order fully received and inventory updated"
        : "Partial delivery received and inventory updated",
      purchaseOrder: updatedOrder,
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (error.message && (
      error.message.includes("required") ||
      error.message.includes("Invalid") ||
      error.message.includes("exceeds") ||
      error.message.includes("Duplicate") ||
      error.message.includes("not found") ||
      error.message.includes("does not match") ||
      error.message.includes("Expiry date") ||
      error.message.includes("expiry date") ||
      error.message.includes("future")
    )) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createPurchaseOrder,
  getPurchaseOrders,
  getPurchaseOrderById,
  updatePurchaseOrder,
  placePurchaseOrder,
  cancelPurchaseOrder,
  receivePurchaseOrder,
};
