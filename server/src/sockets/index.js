import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { User } from "../modules/auth/model.js";
import { createAIProvider } from "../ai/provider.js";
import { registerChatHandlers } from "./chatHandler.js";
import { handshakeSchema } from "./validation.js";

export function createSocketServer(httpServer, { provider = createAIProvider() } = {}) {
  const io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
    transports: ["websocket", "polling"],
  });

  io.use(async (socket, next) => {
    try {
      const { token } = handshakeSchema.parse(socket.handshake.auth);
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
      if (typeof payload === "string" || payload.type !== "access" || !payload.sub) {
        throw new Error("Access token is invalid.");
      }
      const user = await User.findById(payload.sub).select("_id role").lean();
      if (!user) throw new Error("Account is no longer available.");
      socket.data.user = { id: user._id.toString(), role: user.role };
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    registerChatHandlers(io, socket, provider);
  });

  return io;
}
