const mongoose = require("mongoose");
const Supplier = require("../models/Supplier");

const generateSupplierCode = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `SUP-${Date.now().toString().slice(-6)}${Math.floor(
      Math.random() * 90 + 10
    )}`;

    const exists = await Supplier.exists({ supplierCode: code });

    if (!exists) return code;
  }

  throw new Error("Unable to generate supplier code.");
};

const createSupplier = async (req, res, next) => {
  try {
    const {
      companyName,
      contactPerson,
      phone,
      alternatePhone,
      email,
      address,
      city,
      state,
      pincode,
      gstin,
      paymentTermsDays,
      notes,
    } = req.body;

    if (!companyName?.trim() || !phone?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Company name and phone number are required.",
      });
    }

    const parsedPaymentTerms = Number(paymentTermsDays ?? 0);

    if (
      !Number.isInteger(parsedPaymentTerms) ||
      parsedPaymentTerms < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment terms must be a non-negative whole number.",
      });
    }

    const normalizedGSTIN = gstin?.trim().toUpperCase() || "";

    if (
      normalizedGSTIN &&
      !/^[0-9A-Z]{15}$/.test(normalizedGSTIN)
    ) {
      return res.status(400).json({
        success: false,
        message: "GSTIN must contain 15 alphanumeric characters.",
      });
    }

    if (normalizedGSTIN) {
      const existingGSTIN = await Supplier.findOne({
        gstin: normalizedGSTIN,
      });

      if (existingGSTIN) {
        return res.status(409).json({
          success: false,
          message: "This GSTIN is already registered.",
        });
      }
    }

    const supplier = await Supplier.create({
      supplierCode: await generateSupplierCode(),
      companyName: companyName.trim(),
      contactPerson: contactPerson?.trim() || "",
      phone: phone.trim(),
      alternatePhone: alternatePhone?.trim() || "",
      email: email?.trim().toLowerCase() || "",
      address: address?.trim() || "",
      city: city?.trim() || "",
      state: state?.trim() || "",
      pincode: pincode?.trim() || "",
      gstin: normalizedGSTIN || undefined,
      paymentTermsDays: parsedPaymentTerms,
      notes: notes?.trim() || "",
      createdBy: req.user.userId,
      active: true,
    });

    return res.status(201).json({
      success: true,
      message: "Supplier registered successfully.",
      supplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate supplier code or GSTIN.",
      });
    }

    next(error);
  }
};

const getSuppliers = async (req, res, next) => {
  try {
    const { search, active } = req.query;
    const filter = {};

    if (active !== undefined) {
      if (!["true", "false"].includes(active)) {
        return res.status(400).json({
          success: false,
          message: "Invalid active filter.",
        });
      }

      filter.active = active === "true";
    }

    if (search?.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const expression = new RegExp(escaped, "i");

      filter.$or = [
        { supplierCode: expression },
        { companyName: expression },
        { contactPerson: expression },
        { phone: expression },
        { email: expression },
        { gstin: expression },
      ];
    }

    const suppliers = await Supplier.find(filter).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: suppliers.length,
      suppliers,
    });
  } catch (error) {
    next(error);
  }
};

const updateSupplier = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier ID.",
      });
    }

    const allowedFields = [
      "companyName",
      "contactPerson",
      "phone",
      "alternatePhone",
      "email",
      "address",
      "city",
      "state",
      "pincode",
      "gstin",
      "paymentTermsDays",
      "notes",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid supplier fields provided.",
      });
    }

    if (updates.companyName !== undefined) {
      if (
        typeof updates.companyName !== "string" ||
        !updates.companyName.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Company name cannot be empty.",
        });
      }

      updates.companyName = updates.companyName.trim();
    }

    if (updates.phone !== undefined) {
      if (
        typeof updates.phone !== "string" ||
        !updates.phone.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Phone number cannot be empty.",
        });
      }

      updates.phone = updates.phone.trim();
    }

    if (updates.email !== undefined) {
      updates.email = String(updates.email).trim().toLowerCase();
    }

    if (updates.gstin !== undefined) {
      updates.gstin = String(updates.gstin).trim().toUpperCase();

      if (
        updates.gstin &&
        !/^[0-9A-Z]{15}$/.test(updates.gstin)
      ) {
        return res.status(400).json({
          success: false,
          message: "GSTIN must contain 15 alphanumeric characters.",
        });
      }

      if (updates.gstin) {
        const duplicate = await Supplier.findOne({
          gstin: updates.gstin,
          _id: { $ne: id },
        });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message: "This GSTIN belongs to another supplier.",
          });
        }
      } else {
        updates.gstin = undefined;
      }
    }

    if (updates.paymentTermsDays !== undefined) {
      const days = Number(updates.paymentTermsDays);

      if (!Number.isInteger(days) || days < 0) {
        return res.status(400).json({
          success: false,
          message: "Payment terms must be a non-negative whole number.",
        });
      }

      updates.paymentTermsDays = days;
    }

    const supplier = await Supplier.findByIdAndUpdate(
      id,
      updates,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Supplier updated successfully.",
      supplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate GSTIN.",
      });
    }

    next(error);
  }
};

const updateSupplierStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { active } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier ID.",
      });
    }

    if (typeof active !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Active status must be true or false.",
      });
    }

    const supplier = await Supplier.findByIdAndUpdate(
      id,
      { active },
      { new: true, runValidators: true }
    );

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Supplier ${active ? "activated" : "deactivated"} successfully.`,
      supplier,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSupplier,
  getSuppliers,
  updateSupplier,
  updateSupplierStatus,
};
