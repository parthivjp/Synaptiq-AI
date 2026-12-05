import mongoose from "mongoose";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { createSocketServer } from "./sockets/index.js";

const app = createApp();
const server = createServer(app);
const io = createSocketServer(server);

if (env.MONGODB_URI) {
  await mongoose.connect(env.MONGODB_URI);
  console.info("Connected to MongoDB");
} else {
  console.warn("MONGODB_URI is not configured; database-backed routes are unavailable.");
}

server.listen(env.PORT, () => {
  console.info(`API listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal) {
  console.info(`Received ${signal}; shutting down`);
  io.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
