const AuditLog = require("../models/AuditLog");

// GET /api/admin/audit-logs
const getAuditLogs = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = "",
      module,
      action,
      status,
      from,
      to,
    } = req.query;

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageLimit = Math.min(
      Math.max(parseInt(limit, 10) || 20, 1),
      100
    );

    const filter = {};

    // Filter by module
    if (module) {
      filter.module = module.toUpperCase();
    }

    // Filter by action
    if (action) {
      filter.action = action.toUpperCase();
    }

    // Filter by status
    if (status) {
      const normalizedStatus = status.toUpperCase();

      if (!["SUCCESS", "FAILED"].includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be SUCCESS or FAILED",
        });
      }

      filter.status = normalizedStatus;
    }

    // Filter by date range
    if (from || to) {
      filter.createdAt = {};

      if (from) {
        const fromDate = new Date(from);

        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid from date",
          });
        }

        filter.createdAt.$gte = fromDate;
      }

      if (to) {
        const toDate = new Date(to);

        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid to date",
          });
        }

        // Include the entire selected day when YYYY-MM-DD is supplied
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
          toDate.setHours(23, 59, 59, 999);
        }

        filter.createdAt.$lte = toDate;
      }
    }

    // Search by user, email, description, module or action
    if (search.trim()) {
      const searchRegex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      filter.$or = [
        { actorName: searchRegex },
        { actorEmail: searchRegex },
        { description: searchRegex },
        { module: searchRegex },
        { action: searchRegex },
      ];
    }

    const skip = (currentPage - 1) * pageLimit;

    const [logs, totalLogs] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageLimit)
        .lean(),

      AuditLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: logs,
      pagination: {
        currentPage,
        limit: pageLimit,
        totalLogs,
        totalPages: Math.ceil(totalLogs / pageLimit),
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAuditLogs,
};