import { createServer } from "node:http";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongo;
let io;

async function start() {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();

  const [{ env }, { User }, { createApp }, { createSocketServer }, bcrypt] = await Promise.all([
    import("./config/env.js"),
    import("./modules/auth/model.js"),
    import("./app.js"),
    import("./sockets/index.js"),
    import("bcryptjs"),
  ]);
  await mongoose.connect(env.MONGODB_URI);
  await User.create({
    email: process.env.E2E_ADMIN_EMAIL,
    passwordHash: await bcrypt.default.hash(process.env.E2E_ADMIN_PASSWORD, 12),
    role: "admin",
  });

  const server = createServer(createApp());
  io = createSocketServer(server);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(env.PORT, "127.0.0.1", resolve);
  });
  console.info(`E2E API listening on http://127.0.0.1:${env.PORT}`);
}

async function shutdown() {
  if (io) await new Promise((resolve) => io.close(resolve));
  await mongoose.disconnect();
  await mongo?.stop();
}

process.once("SIGINT", () => void shutdown().finally(() => process.exit(0)));
process.once("SIGTERM", () => void shutdown().finally(() => process.exit(0)));

start().catch(async (error) => {
  console.error("Could not start the E2E API.", error);
  await shutdown();
  process.exitCode = 1;
});
