const PharmacyTransaction = require("../models/PharmacyTransaction");
const MedicineStock = require("../models/MedicineStock");

const getPharmacyAnalytics = async (req, res, next) => {
  try {
    const { dateFrom, dateTo } = req.query;

    const endDate = dateTo ? new Date(dateTo) : new Date();
    const startDate = dateFrom
      ? new Date(dateFrom)
      : new Date(endDate.getTime() - 29 * 24 * 60 * 60 * 1000);

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate > endDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date range.",
      });
    }

    // Include the complete final calendar day.
    if (dateTo) {
      endDate.setHours(23, 59, 59, 999);
    }

    const transactionFilter = {
      dispensedAt: {
        $gte: startDate,
        $lte: endDate,
      },
      dispensingStatus: { $ne: "CANCELLED" },
      paymentStatus: { $ne: "CANCELLED" },
    };

    const transactions = await PharmacyTransaction.find(
      transactionFilter
    )
      .select(
        "transactionId dispensedAt channel saleType items subtotal totalAmount refundAmount amountPaid changeDue paymentStatus paymentMethod"
      )
      .lean();

    let grossSales = 0;
    let refunds = 0;
    let revenue = 0;
    let costOfGoodsSold = 0;
    let collectedPayments = 0;
    let outstandingPayments = 0;
    let itemCount = 0;
    let missingCostItems = 0;

    const medicineSales = {};
    const dailySales = {};
    const paymentBreakdown = {
      CASH: 0,
      UPI: 0,
      CARD: 0,
    };

    transactions.forEach((transaction) => {
      const transactionRevenue = Number(transaction.totalAmount || 0);
      const refund = Number(transaction.refundAmount || 0);

      grossSales += transactionRevenue;
      refunds += refund;
      revenue += Math.max(0, transactionRevenue - refund);

      collectedPayments += Math.max(
        0,
        Number(transaction.amountPaid || 0) -
          Number(transaction.changeDue || 0)
      );

      outstandingPayments += Math.max(
        0,
        transactionRevenue -
          refund -
          Number(transaction.amountPaid || 0)
      );

      const method = transaction.paymentMethod || "CASH";

      if (Object.prototype.hasOwnProperty.call(paymentBreakdown, method)) {
        paymentBreakdown[method] += Number(transaction.amountPaid || 0);
      }

      const saleDate = new Date(transaction.dispensedAt)
        .toISOString()
        .slice(0, 10);

      if (!dailySales[saleDate]) {
        dailySales[saleDate] = {
          date: saleDate,
          sales: 0,
          transactions: 0,
        };
      }

      dailySales[saleDate].sales += Math.max(
        0,
        transactionRevenue - refund
      );
      dailySales[saleDate].transactions += 1;

      (transaction.items || []).forEach((item) => {
        const quantity = Number(item.quantity || 0);
        const sellingTotal = Number(item.totalPrice || 0);
        const purchasePrice = Number(item.purchasePrice || 0);

        itemCount += quantity;

        if (
          item.purchasePrice === undefined ||
          item.purchasePrice === null
        ) {
          missingCostItems += quantity;
        } else {
          costOfGoodsSold += purchasePrice * quantity;
        }

        const medicineName = item.medicineName || "Unknown medicine";

        if (!medicineSales[medicineName]) {
          medicineSales[medicineName] = {
            medicineName,
            quantitySold: 0,
            sales: 0,
          };
        }

        medicineSales[medicineName].quantitySold += quantity;
        medicineSales[medicineName].sales += sellingTotal;
      });
    });

    const hasCompleteCostData = missingCostItems === 0;

    const grossProfit = hasCompleteCostData
      ? revenue - costOfGoodsSold
      : null;

    const profitMargin =
      hasCompleteCostData && revenue > 0
        ? (grossProfit / revenue) * 100
        : null;

    const topSellingMedicines = Object.values(medicineSales)
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 10);

    const salesTrend = Object.values(dailySales).sort(
      (a, b) => a.date.localeCompare(b.date)
    );

    const [activeStock, expiredStock, expiringStock] = await Promise.all([
      MedicineStock.countDocuments({
        active: true,
        availableQuantity: { $gt: 0 },
        expiryDate: { $gt: new Date() },
      }),
      MedicineStock.countDocuments({
        availableQuantity: { $gt: 0 },
        expiryDate: { $lte: new Date() },
      }),
      MedicineStock.countDocuments({
        active: true,
        availableQuantity: { $gt: 0 },
        expiryDate: {
          $gt: new Date(),
          $lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      period: {
        dateFrom: startDate,
        dateTo: endDate,
      },
      summary: {
        totalTransactions: transactions.length,
        totalItemsSold: itemCount,
        grossSales: Number(grossSales.toFixed(2)),
        refunds: Number(refunds.toFixed(2)),
        revenue: Number(revenue.toFixed(2)),
        costOfGoodsSold: Number(costOfGoodsSold.toFixed(2)),
        grossProfit:
          grossProfit === null ? null : Number(grossProfit.toFixed(2)),
        profitMargin:
          profitMargin === null ? null : Number(profitMargin.toFixed(2)),
        collectedPayments: Number(collectedPayments.toFixed(2)),
        outstandingPayments: Number(outstandingPayments.toFixed(2)),
        missingCostItems,
      },
      salesTrend,
      topSellingMedicines,
      paymentBreakdown,
      inventory: {
        activeStockBatches: activeStock,
        expiredStockBatches: expiredStock,
        expiringWithin30Days: expiringStock,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPharmacyAnalytics,
};
