
/**
 * Real-time Hospital Reports Event Helper
 * Sends report update events to authenticated administrators.
 */

const emitReportsUpdated = (req, entity, action) => {
  try {
    const io = req.app.get("io");

    if (!io) {
      console.warn("Socket.IO is unavailable.");
      return;
    }

    io.to("admins").emit("reports:updated", {
      entity,
      action,
      at: new Date().toISOString(),
    });

    console.log(
      `Hospital reports updated: ${entity} - ${action}`
    );
  } catch (error) {
    console.error(
      "Failed to emit hospital reports update:",
      error
    );
  }
};

module.exports = emitReportsUpdated;
