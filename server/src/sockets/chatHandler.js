import mongoose from "mongoose";
import { buildContext, estimateTokens } from "../ai/contextBuilder.js";
import { cacheKey, responseCache } from "../ai/cache.js";
import { env } from "../config/env.js";
import { Conversation, Message } from "../modules/conversations/model.js";
import { allowSocketMessage } from "./rateLimit.js";
import { joinSchema, sendSchema, stopSchema } from "./validation.js";

const ROOM_PREFIX = "conversation:";

function emitError(socket, message, code = "INVALID_PAYLOAD", requestId) {
  socket.emit("chat:error", { code, message, requestId });
}

function validatePayload(schema, payload) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const error = new Error("Socket payload is invalid.");
    error.code = "VALIDATION_ERROR";
    throw error;
  }
  return result.data;
}

function waitForRetry(delay, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Generation stopped.", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, delay);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Generation stopped.", "AbortError"));
      },
      { once: true },
    );
  });
}

async function* streamWithRetry(provider, messages, signal) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let emitted = false;
    const timeoutSignal = AbortSignal.timeout(env.AI_TIMEOUT_MS);
    const attemptSignal = AbortSignal.any([signal, timeoutSignal]);
    try {
      for await (const token of provider.streamChat({ messages, signal: attemptSignal })) {
        emitted = true;
        yield token;
      }
      return;
    } catch (error) {
      if (signal.aborted || emitted || attempt === 2) throw error;
      await waitForRetry(200 * 2 ** attempt, signal);
    }
  }
}

function safeErrorMessage() {
  return "The assistant couldn't generate a reply. Please try again.";
}

export function registerChatHandlers(io, socket, provider) {
  const activeGenerations = new Map();

  socket.on("chat:join", async (payload, acknowledge = () => {}) => {
    try {
      const { conversationId } = validatePayload(joinSchema, payload);
      const exists = await Conversation.exists({ _id: conversationId, userId: socket.data.user.id });
      if (!exists) {
        acknowledge({ ok: false, error: "Conversation was not found." });
        return;
      }
      socket.join(`${ROOM_PREFIX}${conversationId}`);
      acknowledge({ ok: true, conversationId });
    } catch {
      acknowledge({ ok: false, error: "Invalid conversation request." });
    }
  });

  socket.on("chat:send", async (payload, acknowledge = () => {}) => {
    let requestId;
    let conversationId;
    try {
      const data = validatePayload(sendSchema, payload);
      ({ requestId, conversationId } = data);
      if (!socket.rooms.has(`${ROOM_PREFIX}${conversationId}`)) {
        acknowledge({ ok: false, error: "Join this conversation before sending a message." });
        return;
      }
      if (!allowSocketMessage(socket.data.user.id, socket.handshake.address)) {
        acknowledge({ ok: false, error: "Message rate limit exceeded." });
        emitError(socket, "You're sending messages too quickly. Please wait a moment.", "RATE_LIMITED", requestId);
        return;
      }
      if (activeGenerations.has(requestId)) {
        acknowledge({ ok: false, error: "This request is already being generated." });
        return;
      }

      const conversation = await Conversation.findOne({ _id: conversationId, userId: socket.data.user.id });
      if (!conversation) {
        acknowledge({ ok: false, error: "Conversation was not found." });
        return;
      }
      if (data.category) conversation.category = data.category;
      const userMessage = await Message.create({
        conversationId,
        userId: socket.data.user.id,
        role: "user",
        content: data.content,
      });
      if (conversation.title === "New conversation") {
        const earlier = await Message.exists({
          conversationId,
          role: "user",
          _id: { $ne: userMessage._id },
        });
        if (!earlier) conversation.title = data.content.replace(/\s+/g, " ").trim().slice(0, 60);
      }
      conversation.updatedAt = new Date();
      await conversation.save();

      const recent = await Message.find({ conversationId, userId: socket.data.user.id })
        .sort({ createdAt: -1, _id: -1 })
        .limit(40)
        .lean();
      const context = buildContext(
        recent.reverse().map(({ role, content }) => ({ role, content })),
        conversation.category,
      );
      const key = cacheKey(context, provider.constructor.name);
      const controller = new AbortController();
      activeGenerations.set(requestId, { controller, conversationId });
      io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:user-message", {
        conversationId,
        requestId,
        message: {
          id: userMessage._id.toString(),
          role: userMessage.role,
          content: userMessage.content,
          createdAt: userMessage.createdAt,
        },
        conversation: {
          id: conversation._id.toString(),
          title: conversation.title,
          category: conversation.category,
          updatedAt: conversation.updatedAt,
        },
      });
      acknowledge({ ok: true, requestId, messageId: userMessage._id.toString() });

      const assistantId = new mongoose.Types.ObjectId();
      let response = responseCache.get(key);
      const startedAt = Date.now();
      try {
        if (response) {
          for (let offset = 0; offset < response.length; offset += 12) {
            if (controller.signal.aborted) throw new DOMException("Generation stopped.", "AbortError");
            io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:token", {
              conversationId,
              requestId,
              messageId: assistantId.toString(),
              token: response.slice(offset, offset + 12),
            });
            await new Promise((resolve) => setImmediate(resolve));
          }
        } else {
          response = "";
          for await (const token of streamWithRetry(provider, context, controller.signal)) {
            response += token;
            io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:token", {
              conversationId,
              requestId,
              messageId: assistantId.toString(),
              token,
            });
          }
          responseCache.set(key, response);
        }

        if (controller.signal.aborted) throw new DOMException("Generation stopped.", "AbortError");
        if (!response.trim()) throw new Error("AI provider returned an empty response.");
        const responseTimeMs = Date.now() - startedAt;
        const assistantMessage = await Message.create({
          _id: assistantId,
          conversationId,
          userId: socket.data.user.id,
          role: "assistant",
          content: response,
          tokenUsage: { input: estimateTokens(JSON.stringify(context)), output: estimateTokens(response) },
          responseTimeMs,
        });
        conversation.updatedAt = new Date();
        await conversation.save();
        io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:done", {
          conversationId,
          requestId,
          message: {
            id: assistantMessage._id.toString(),
            role: assistantMessage.role,
            content: assistantMessage.content,
            tokenUsage: assistantMessage.tokenUsage,
            responseTimeMs: assistantMessage.responseTimeMs,
            createdAt: assistantMessage.createdAt,
          },
        });
      } catch (error) {
        if (error.name === "AbortError" || controller.signal.aborted) {
          io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:stopped", { conversationId, requestId });
        } else {
          console.error("AI generation failed.", { errorType: error.name ?? "Error", requestId });
          io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:error", {
            conversationId,
            requestId,
            code: "AI_GENERATION_FAILED",
            message: safeErrorMessage(),
          });
        }
      } finally {
        activeGenerations.delete(requestId);
      }
    } catch (error) {
      acknowledge({ ok: false, error: error.message });
      if (requestId) emitError(socket, error.message, error.code ?? "CHAT_REQUEST_FAILED", requestId);
    }
  });

  socket.on("chat:stop", (payload, acknowledge = () => {}) => {
    try {
      const { requestId } = validatePayload(stopSchema, payload);
      const generation = activeGenerations.get(requestId);
      if (!generation) {
        acknowledge({ ok: false, error: "No active generation was found." });
        return;
      }
      generation.controller.abort();
      acknowledge({ ok: true });
    } catch (error) {
      acknowledge({ ok: false, error: error.message });
    }
  });

  socket.on("disconnect", () => {
    for (const generation of activeGenerations.values()) generation.controller.abort();
  });
}
