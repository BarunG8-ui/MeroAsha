
require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");

const app = require("./app");
const connectDatabase = require("./config/database");
const {
  authenticateSocket,
} = require("./middleware/socketAuth.middleware");

const PORT = process.env.PORT || 5001;

// ============================================================
// CORS
// ============================================================

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",

  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

const socketCors = {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
};

// ============================================================
// START SERVER
// ============================================================

const startServer = async () => {
  try {
    await connectDatabase();

    const httpServer = http.createServer(app);

    // Main Socket.IO server
    const io = new Server(httpServer, {
      cors: socketCors,
    });

    app.set("io", io);

    // ========================================================
    // AUTHENTICATED SOCKET NAMESPACE
    // ========================================================

    io.use(authenticateSocket);

    io.on("connection", (socket) => {
      const userId = socket.user._id.toString();
      const userRole = String(socket.user.role || "").toUpperCase();

      // Personal user room
      socket.join(`user:${userId}`);

      // Administrator room
      if (userRole === "ADMIN") {
        socket.join("admins");
        console.log(`ADMIN joined: ${userId}`);
      }

      // Blood Bank staff room
      if (userRole === "BLOOD_BANK_STAFF") {
        socket.join("blood-bank:staff");
        console.log(`BLOOD BANK STAFF joined: ${userId}`);
      }

      // Doctor room
      if (userRole === "DOCTOR") {
        socket.join("blood-bank:doctors");
      }

      // Nurse room
      if (userRole === "NURSE") {
        socket.join("blood-bank:nurses");
      }

      console.log(
        `Socket connected: ${socket.id} | ${socket.user.email} | ${userRole}`
      );

      socket.on("disconnect", (reason) => {
        console.log(
          `Socket disconnected: ${socket.id} | ${reason}`
        );
      });
    });

    // ========================================================
    // PUBLIC BLOOD BANK NAMESPACE
    // ========================================================
    // No authentication required.
    // Only safe public inventory updates should be emitted here.
    // Do not expose patient, donor or internal staff information.

    const bloodPublicIo = io.of("/blood-public");

    app.set("bloodPublicIo", bloodPublicIo);

    bloodPublicIo.on("connection", (socket) => {
      console.log(
        `Public Blood Bank viewer connected: ${socket.id}`
      );

      socket.on("disconnect", (reason) => {
        console.log(
          `Public Blood Bank viewer disconnected: ${socket.id} | ${reason}`
        );
      });
    });

    // ========================================================
    // START HTTP SERVER
    // ========================================================

    httpServer.listen(PORT, () => {
      console.log(`MeroAsha server running on port ${PORT}`);
      console.log(`Authenticated Socket.IO: ${PORT}`);
      console.log(`Public Blood Bank Socket.IO: /blood-public`);
    });

  } catch (error) {
    console.error(
      "Failed to start MeroAsha server:",
      error
    );

    process.exit(1);
  }
};

startServer();
