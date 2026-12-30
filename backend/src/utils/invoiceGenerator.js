const InvoiceCounter = require("../models/InvoiceCounter");

const generateInvoiceNumber = async ({
  channel,
  session,
  date = new Date(),
}) => {
  if (!["HOSPITAL", "RETAIL"].includes(channel)) {
    throw new Error("Invalid invoice channel");
  }

  if (!session) {
    throw new Error("MongoDB session is required for invoice generation");
  }

  const prefix = channel === "RETAIL" ? "RET" : "HOS";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  const dateKey = `${year}${month}${day}`;
  const counterKey = `${prefix}-${dateKey}`;

  const counter = await InvoiceCounter.findOneAndUpdate(
    { counterKey },
    { $inc: { sequence: 1 } },
    {
      returnDocument: "after",
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  );

  return `${counterKey}-${String(counter.sequence).padStart(6, "0")}`;
};

module.exports = { generateInvoiceNumber };
