"use strict";

require("dotenv").config();

const app = require("./app");
const config = require("./config");

const server = app.listen(config.port, () => {
  console.log(`[server] Coni Wallet API running on port ${config.port} (${config.nodeEnv})`);
  console.log(`[server] Health: http://localhost:${config.port}/health`);
});

process.on("SIGTERM", () => {
  console.info("[server] SIGTERM received, shutting down gracefully");
  server.close(() => process.exit(0));
});

process.on("SIGINT", () => {
  console.info("[server] SIGINT received, shutting down gracefully");
  server.close(() => process.exit(0));
});
