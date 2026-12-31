
const PharmacyTransaction = require("../models/PharmacyTransaction");

const getPharmacySalesReport = async (req, res, next) => {
  try {
    const {
      dateFrom,
      dateTo,
      search,
      paymentStatus,
      paymentMethod,
    } = req.query;

    const page = Number.parseInt(req.query.page ?? "1", 10);
    const limit = Number.parseInt(req.query.limit ?? "10", 10);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid pagination. Page must be positive and limit must be between 1 and 100.",
      });
    }

    const startDate = dateFrom
      ? new Date(dateFrom)
      : new Date(new Date().setDate(new Date().getDate() - 30));

    const endDate = dateTo ? new Date(dateTo) : new Date();

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format.",
      });
    }

    if (dateTo) {
      endDate.setHours(23, 59, 59, 999);
    }

    if (startDate > endDate) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date.",
      });
    }

    const query = {
      dispensedAt: {
        $gte: startDate,
        $lte: endDate,
      },
      dispensingStatus: { $ne: "CANCELLED" },
      paymentStatus: { $ne: "CANCELLED" },
    };

    if (paymentStatus && paymentStatus !== "ALL") {
      query.paymentStatus = paymentStatus;
    }

    if (paymentMethod && paymentMethod !== "ALL") {
      query.paymentMethod = paymentMethod;
    }

    const searchRegex = search?.trim()
      ? new RegExp(
          search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "i"
        )
      : null;

    if (searchRegex) {
      query.$or = [
        { transactionId: searchRegex },
        { "items.medicineName": searchRegex },
        { "items.batchNumber": searchRegex },
      ];
    }

    const totalTransactions =
      await PharmacyTransaction.countDocuments(query);

    const transactions = await PharmacyTransaction.find(query)
      .select(
        "transactionId dispensedAt channel saleType paymentMethod paymentStatus dispensingStatus items"
      )
      .sort({ dispensedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const summaryResult = await PharmacyTransaction.aggregate([
      { $match: query },
      { $unwind: "$items" },
      ...(search && search.trim()
        ? [
            {
              $match: {
                $or: [
                  { transactionId: searchRegex },
                  { "items.medicineName": searchRegex },
                  { "items.batchNumber": searchRegex },
                ],
              },
            },
          ]
        : []),
      {
        $addFields: {
          quantityValue: {
            $convert: {
              input: "$items.quantity",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
          sellingPriceValue: {
            $convert: {
              input: "$items.unitPrice",
              to: "double",
              onError: 0,
              onNull: 0,
            },
          },
          purchasePriceValue: {
            $convert: {
              input: "$items.purchasePrice",
              to: "double",
              onError: null,
              onNull: null,
            },
          },
          totalPriceValue: {
            $convert: {
              input: "$items.totalPrice",
              to: "double",
              onError: null,
              onNull: null,
            },
          },
        },
      },
      {
        $addFields: {
          revenueValue: {
            $cond: [
              {
                $gt: ["$totalPriceValue", 0],
              },
              "$totalPriceValue",
              {
                $multiply: [
                  "$sellingPriceValue",
                  "$quantityValue",
                ],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalItemsSold: { $sum: "$quantityValue" },
          totalRevenue: { $sum: "$revenueValue" },
          totalCost: {
            $sum: {
              $cond: [
                { $eq: ["$purchasePriceValue", null] },
                0,
                {
                  $multiply: [
                    "$purchasePriceValue",
                    "$quantityValue",
                  ],
                },
              ],
            },
          },
          totalGrossProfit: {
            $sum: {
              $cond: [
                { $eq: ["$purchasePriceValue", null] },
                0,
                {
                  $subtract: [
                    "$revenueValue",
                    {
                      $multiply: [
                        "$purchasePriceValue",
                        "$quantityValue",
                      ],
                    },
                  ],
                },
              ],
            },
          },
          missingCostItems: {
            $sum: {
              $cond: [
                { $eq: ["$purchasePriceValue", null] },
                "$quantityValue",
                0,
              ],
            },
          },
        },
      },
    ]);

    const summary = summaryResult[0] || {
      totalItemsSold: 0,
      totalRevenue: 0,
      totalCost: 0,
      totalGrossProfit: 0,
      missingCostItems: 0,
    };

    const reportRows = [];

    for (const transaction of transactions) {
      const transactionMatches = searchRegex?.test(
        transaction.transactionId || ""
      );

      const matchingItems =
        !search || !search.trim() || transactionMatches
          ? transaction.items || []
          : (transaction.items || []).filter(
              (item) =>
                searchRegex.test(item.medicineName || "") ||
                searchRegex.test(item.batchNumber || "")
            );

      for (const item of matchingItems) {
        const quantity = Number(item.quantity || 0);
        const sellingPrice = Number(item.unitPrice || 0);

        const purchasePrice =
          item.purchasePrice === undefined ||
          item.purchasePrice === null
            ? null
            : Number(item.purchasePrice);

        const revenue = Number(
          (
            Number(item.totalPrice) ||
            sellingPrice * quantity
          ).toFixed(2)
        );

        const cost =
          purchasePrice === null
            ? null
            : Number((purchasePrice * quantity).toFixed(2));

        const grossProfit =
          cost === null
            ? null
            : Number((revenue - cost).toFixed(2));

        reportRows.push({
          transactionId: transaction.transactionId,
          date: transaction.dispensedAt,
          channel: transaction.channel,
          saleType: transaction.saleType,
          medicineName: item.medicineName,
          batchNumber: item.batchNumber,
          quantity,
          sellingPrice,
          purchasePrice,
          revenue,
          cost,
          grossProfit,
          paymentMethod: transaction.paymentMethod,
          paymentStatus: transaction.paymentStatus,
          dispensingStatus: transaction.dispensingStatus,
        });
      }
    }

    res.status(200).json({
      success: true,
      period: {
        dateFrom: startDate,
        dateTo: endDate,
      },
      pagination: {
        currentPage: page,
        pageSize: limit,
        totalTransactions,
        totalPages: Math.ceil(totalTransactions / limit),
        hasNextPage: page * limit < totalTransactions,
        hasPreviousPage: page > 1,
      },
      totals: {
        totalTransactions,
        totalItemsSold: summary.totalItemsSold,
        totalRevenue: Number(summary.totalRevenue.toFixed(2)),
        totalCost: Number(summary.totalCost.toFixed(2)),
        totalGrossProfit:
          summary.missingCostItems > 0
            ? null
            : Number(summary.totalGrossProfit.toFixed(2)),
        missingCostItems: summary.missingCostItems,
      },
      report: reportRows,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPharmacySalesReport,
};
