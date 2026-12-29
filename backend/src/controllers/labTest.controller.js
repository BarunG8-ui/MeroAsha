
const mongoose = require("mongoose");
const LabTest = require("../models/LabTest");

// Helper: validate MongoDB document ID
const isValidObjectId = (id) => mongoose.isValidObjectId(id);

// 1. CREATE LAB TEST
exports.createLabTest = async (req, res) => {
  try {
    const {
      name,
      code,
      category,
      description,
      sampleType,
      preparationRequired,
      price,
      turnaroundTime,
      active,
      parameters = [],
    } = req.body;

    if (
      !name ||
      !code ||
      !category ||
      price === undefined ||
      price === null
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, code, category, and price are required.",
      });
    }

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Test name must be a non-empty string.",
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({
        success: false,
        message: "Test code must be a non-empty string.",
      });
    }

    const numericPrice = Number(price);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid non-negative number.",
      });
    }

    if (!Array.isArray(parameters)) {
      return res.status(400).json({
        success: false,
        message: "Parameters must be an array.",
      });
    }

    const seenParameterKeys = new Set();

    for (const parameter of parameters) {
      if (
        !parameter ||
        typeof parameter.key !== "string" ||
        !parameter.key.trim() ||
        typeof parameter.name !== "string" ||
        !parameter.name.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Every parameter must have a key and name.",
        });
      }

      parameter.key = parameter.key.trim().toLowerCase();
      parameter.name = parameter.name.trim();

      if (seenParameterKeys.has(parameter.key)) {
        return res.status(400).json({
          success: false,
          message: "Parameter keys must be unique.",
        });
      }

      seenParameterKeys.add(parameter.key);

      for (const bound of ["normalMin", "normalMax"]) {
        if (parameter[bound] === "" || parameter[bound] === undefined) {
          parameter[bound] = null;
        } else if (parameter[bound] !== null) {
          if (!Number.isFinite(Number(parameter[bound]))) {
            return res.status(400).json({
              success: false,
              message: `${bound} must be a valid number.`,
            });
          }
          parameter[bound] = Number(parameter[bound]);
        }
      }

      if (
        parameter.normalMin !== null &&
        parameter.normalMin !== undefined &&
        parameter.normalMax !== null &&
        parameter.normalMax !== undefined &&
        parameter.normalMin > parameter.normalMax
      ) {
        return res.status(400).json({
          success: false,
          message: "Minimum reference value cannot exceed maximum.",
        });
      }

      if (
        parameter.required !== undefined &&
        typeof parameter.required !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: "Parameter required must be a boolean.",
        });
      }
    }

    const normalizedName = name.trim();
    const normalizedCode = code.trim().toUpperCase();

    const existingTest = await LabTest.findOne({
      $or: [
        { name: normalizedName },
        { code: normalizedCode },
      ],
    });

    if (existingTest) {
      return res.status(409).json({
        success: false,
        message: "A laboratory test with this name or code already exists.",
      });
    }

    const labTest = await LabTest.create({
      name: normalizedName,
      code: normalizedCode,
      category,
      description,
      sampleType,
      preparationRequired,
      price: numericPrice,
      turnaroundTime,
      active: active === undefined ? true : active,
      parameters,
    });

    return res.status(201).json({
      success: true,
      message: "Laboratory test created successfully.",
      data: labTest,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A laboratory test with this name or code already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Create lab test error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create laboratory test.",
    });
  }
};

// 2. GET ALL LAB TESTS
exports.getAllLabTests = async (req, res) => {
  try {
    const {
      search = "",
      category,
      active,
      page = "1",
      limit = "20",
    } = req.query;

    const pageNumber = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 100.",
      });
    }

    const filter = {};

    if (typeof search === "string" && search.trim()) {
      const escapedSearch = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: escapedSearch, $options: "i" } },
        { code: { $regex: escapedSearch, $options: "i" } },
      ];
    }

    if (category) {
      filter.category = category;
    }

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Active must be true or false.",
        });
      }

      filter.active = active === "true";
    }

    const skip = (pageNumber - 1) * pageSize;

    const [tests, total] = await Promise.all([
      LabTest.find(filter)
        .sort({ name: 1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      LabTest.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: tests.length,
      total,
      page: pageNumber,
      pages: Math.ceil(total / pageSize),
      data: tests,
    });
  } catch (error) {
    console.error("Get lab tests error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory tests.",
    });
  }
};

// 3. GET ACTIVE LAB TESTS
exports.getActiveLabTests = async (req, res) => {
  try {
    const tests = await LabTest.find({ active: true })
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: tests.length,
      data: tests,
    });
  } catch (error) {
    console.error("Get active lab tests error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve active laboratory tests.",
    });
  }
};

// 4. GET ONE LAB TEST
exports.getLabTestById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory test ID.",
      });
    }

    const labTest = await LabTest.findById(id).lean();

    if (!labTest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory test not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: labTest,
    });
  } catch (error) {
    console.error("Get lab test error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve laboratory test.",
    });
  }
};

// 5. UPDATE LAB TEST
exports.updateLabTest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory test ID.",
      });
    }

    const allowedFields = [
      "name",
      "code",
      "category",
      "description",
      "sampleType",
      "preparationRequired",
      "price",
      "turnaroundTime",
      "active",
      "parameters",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (updates.parameters !== undefined) {
      if (!Array.isArray(updates.parameters)) {
        return res.status(400).json({
          success: false,
          message: "Parameters must be an array.",
        });
      }

      const seenKeys = new Set();

      for (const parameter of updates.parameters) {
        if (
          !parameter ||
          typeof parameter.key !== "string" ||
          !parameter.key.trim() ||
          typeof parameter.name !== "string" ||
          !parameter.name.trim()
        ) {
          return res.status(400).json({
            success: false,
            message: "Every parameter must have a key and name.",
          });
        }

        const key = parameter.key.trim().toLowerCase();

        if (seenKeys.has(key)) {
          return res.status(400).json({
            success: false,
            message: "Parameter keys must be unique.",
          });
        }

        seenKeys.add(key);

        for (const bound of ["normalMin", "normalMax"]) {
          if (
            parameter[bound] !== undefined &&
            parameter[bound] !== null &&
            parameter[bound] !== "" &&
            !Number.isFinite(Number(parameter[bound]))
          ) {
            return res.status(400).json({
              success: false,
              message: `${bound} must be a valid number.`,
            });
          }

          if (parameter[bound] === "") {
            parameter[bound] = null;
          } else if (parameter[bound] !== undefined && parameter[bound] !== null) {
            parameter[bound] = Number(parameter[bound]);
          }
        }

        if (
          parameter.normalMin !== null &&
          parameter.normalMin !== undefined &&
          parameter.normalMax !== null &&
          parameter.normalMax !== undefined &&
          parameter.normalMin > parameter.normalMax
        ) {
          return res.status(400).json({
            success: false,
            message: "Minimum reference value cannot exceed maximum.",
          });
        }

        if (
          parameter.required !== undefined &&
          typeof parameter.required !== "boolean"
        ) {
          return res.status(400).json({
            success: false,
            message: "Parameter required must be a boolean.",
          });
        }

        parameter.key = key;
        parameter.name = parameter.name.trim();
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update.",
      });
    }

    if (
      updates.name !== undefined &&
      (typeof updates.name !== "string" || !updates.name.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Test name must be a non-empty string.",
      });
    }

    if (updates.name !== undefined) {
      updates.name = updates.name.trim();
    }

    if (updates.code !== undefined) {
      if (typeof updates.code !== "string" || !updates.code.trim()) {
        return res.status(400).json({
          success: false,
          message: "Test code must be a non-empty string.",
        });
      }

      updates.code = updates.code.trim().toUpperCase();
    }

    if (updates.price !== undefined) {
      const numericPrice = Number(updates.price);

      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be a valid non-negative number.",
        });
      }

      updates.price = numericPrice;
    }

    if (
      updates.active !== undefined &&
      typeof updates.active !== "boolean"
    ) {
      return res.status(400).json({
        success: false,
        message: "Active must be a boolean.",
      });
    }

    const labTest = await LabTest.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!labTest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory test not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Laboratory test updated successfully.",
      data: labTest,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A laboratory test with this name or code already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Update lab test error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update laboratory test.",
    });
  }
};

// 6. DEACTIVATE LAB TEST
exports.deactivateLabTest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid laboratory test ID.",
      });
    }

    const labTest = await LabTest.findByIdAndUpdate(
      id,
      { $set: { active: false } },
      { new: true, runValidators: true }
    );

    if (!labTest) {
      return res.status(404).json({
        success: false,
        message: "Laboratory test not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Laboratory test deactivated successfully.",
      data: labTest,
    });
  } catch (error) {
    console.error("Deactivate lab test error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate laboratory test.",
    });
  }
};
