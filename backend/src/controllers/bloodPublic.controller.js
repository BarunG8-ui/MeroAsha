
const BloodInventory = require("../models/BloodInventory");

const getPublicBloodAvailability = async (req, res) => {
  try {
    const now = new Date();

    const inventory = await BloodInventory.find({
      active: true,
      unitsAvailable: { $gt: 0 },
      expiryDate: { $gt: now },
      status: { $in: ["AVAILABLE", "LOW_STOCK"] },
    })
      .select(
        "bloodGroup componentType unitsAvailable status storageLocation updatedAt"
      )
      .sort({ bloodGroup: 1, componentType: 1 })
      .lean();

    const summary = inventory.map((item) => ({
      bloodGroup: item.bloodGroup,
      componentType: item.componentType,
      unitsAvailable: item.unitsAvailable,
      status: item.status,
      storageLocation: item.storageLocation,
      lastUpdated: item.updatedAt,
    }));

    return res.status(200).json({
      success: true,
      message: "Recorded blood availability retrieved successfully",
      count: summary.length,
      data: summary,
      disclaimer:
        "Availability is informational and must be confirmed by Blood Bank staff. It does not guarantee reservation or transfusion compatibility.",
    });
  } catch (error) {
    console.error("Public blood availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve blood availability",
    });
  }
};

module.exports = {
  getPublicBloodAvailability,
};
