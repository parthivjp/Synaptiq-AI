import mongoose from "mongoose";
import { buildContext, estimateTokens } from "../ai/contextBuilder.js";
import { cacheKey, responseCache } from "../ai/cache.js";
import { env } from "../config/env.js";
import { Conversation, Message } from "../modules/conversations/model.js";
import { allowSocketMessage } from "./rateLimit.js";
import { joinSchema, regenerateSchema, sendSchema, stopSchema } from "./validation.js";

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
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delay);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Generation stopped.", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isRetryableProviderError(error) {
  const status = error.status ?? error.statusCode;
  if (
    ["invalid_api_key", "insufficient_quota", "credit_balance_exhausted", "model_not_found"].includes(
      error.code,
    )
  ) {
    return false;
  }
  return status === undefined || [408, 409, 429].includes(status) || status >= 500;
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
      if (signal.aborted || emitted || attempt === 2 || !isRetryableProviderError(error)) throw error;
      await waitForRetry(200 * 2 ** attempt, signal);
    }
  }
}

function safeErrorMessage(error) {
  const status = error.status ?? error.statusCode;
  const isGemini = env.AI_PROVIDER === "gemini";
  const providerName = isGemini ? "Gemini" : "OpenAI";
  const apiKeyName = isGemini ? "GEMINI_API_KEY" : "OPENAI_API_KEY";
  if (status === 401 || error.code === "invalid_api_key") {
    return isGemini
      ? `The ${providerName} API rejected its credentials. Check ${apiKeyName} on the server.`
      : "The AI provider rejected its credentials. Check OPENAI_API_KEY on the server.";
  }
  if (["insufficient_quota", "credit_balance_exhausted"].includes(error.code)) {
    return isGemini
      ? "Gemini API quota is exhausted. Check the provider's billing and usage limits for this key."
      : "The OpenAI API account has no remaining credits. Add API credits or enable billing for this key.";
  }
  if (status === 429) {
    return isGemini
      ? "Gemini is rate-limiting requests. Please wait a moment and try again."
      : "The AI provider is rate-limiting requests. Please wait a moment and try again.";
  }
  if (status === 404 || error.code === "model_not_found") {
    const modelName = env.AI_PROVIDER === "gemini" ? "GEMINI_MODEL" : "OPENAI_MODEL";
    return isGemini
      ? `The configured ${providerName} model is unavailable. Check ${modelName} on the server.`
      : "The configured AI model is unavailable. Check OPENAI_MODEL on the server.";
  }
  if (error.name === "APIConnectionError" || error.name === "APIConnectionTimeoutError") {
    return isGemini
      ? `${providerName} could not be reached. Check the server's network connection and try again.`
      : "The AI provider could not be reached. Check the server's network connection and try again.";
  }
  return "The assistant couldn't generate a reply. Please try again.";
}

async function runGeneration({
  io,
  socket,
  provider,
  activeGenerations,
  conversation,
  requestId,
  context,
  replacedMessageId,
  cacheEnabled = true,
}) {
  const conversationId = conversation._id.toString();
  const controller = new AbortController();
  activeGenerations.set(requestId, { controller, conversationId });
  const assistantId = new mongoose.Types.ObjectId();
  const key = cacheKey(context, provider.constructor.name);
  let response = cacheEnabled ? responseCache.get(key) : undefined;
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
      if (cacheEnabled) responseCache.set(key, response);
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
    if (replacedMessageId) {
      await Message.deleteOne({
        _id: replacedMessageId,
        conversationId,
        userId: socket.data.user.id,
        role: "assistant",
      });
    }
    conversation.updatedAt = new Date();
    await conversation.save();
    io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:done", {
      conversationId,
      requestId,
      replacedMessageId,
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
      console.error("AI generation failed.", {
        errorType: error.name ?? "Error",
        status: error.status ?? error.statusCode,
        code: error.code,
        requestId,
      });
      io.to(`${ROOM_PREFIX}${conversationId}`).emit("chat:error", {
        conversationId,
        requestId,
        code: "AI_GENERATION_FAILED",
        message: safeErrorMessage(error),
      });
    }
  } finally {
    activeGenerations.delete(requestId);
  }
}

function historyBefore(message, userId, conversationId) {
  return Message.find({
    userId,
    conversationId,
    $or: [
      { createdAt: { $lt: message.createdAt } },
      { createdAt: message.createdAt, _id: { $lt: message._id } },
    ],
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(40)
    .lean();
}

function buildHistoryContext(messages, category) {
  return buildContext(
    messages.reverse().map(({ role, content }) => ({ role, content })),
    category,
  );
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
        emitError(
          socket,
          "You're sending messages too quickly. Please wait a moment.",
          "RATE_LIMITED",
          requestId,
        );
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
      const context = buildHistoryContext(recent, conversation.category);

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
      await runGeneration({ io, socket, provider, activeGenerations, conversation, requestId, context });
    } catch (error) {
      acknowledge({ ok: false, error: error.message });
      if (requestId) emitError(socket, error.message, error.code ?? "CHAT_REQUEST_FAILED", requestId);
    }
  });

  socket.on("chat:regenerate", async (payload, acknowledge = () => {}) => {
    let requestId;
    try {
      const data = validatePayload(regenerateSchema, payload);
      requestId = data.requestId;
      if (!socket.rooms.has(`${ROOM_PREFIX}${data.conversationId}`)) {
        acknowledge({ ok: false, error: "Join this conversation before regenerating a response." });
        return;
      }
      if (!allowSocketMessage(socket.data.user.id, socket.handshake.address)) {
        acknowledge({ ok: false, error: "Message rate limit exceeded." });
        emitError(
          socket,
          "You're sending messages too quickly. Please wait a moment.",
          "RATE_LIMITED",
          requestId,
        );
        return;
      }
      if (activeGenerations.has(requestId)) {
        acknowledge({ ok: false, error: "This request is already being generated." });
        return;
      }

      const conversation = await Conversation.findOne({
        _id: data.conversationId,
        userId: socket.data.user.id,
      });
      const previousAssistant = await Message.findOne({
        _id: data.assistantMessageId,
        conversationId: data.conversationId,
        userId: socket.data.user.id,
        role: "assistant",
      }).lean();
      if (!conversation || !previousAssistant) {
        acknowledge({ ok: false, error: "Assistant response was not found." });
        return;
      }
      const latest = await Message.findOne({
        conversationId: data.conversationId,
        userId: socket.data.user.id,
      })
        .sort({ createdAt: -1, _id: -1 })
        .select("_id")
        .lean();
      if (latest?._id.toString() !== previousAssistant._id.toString()) {
        acknowledge({ ok: false, error: "Only the latest assistant response can be regenerated." });
        return;
      }

      const context = buildHistoryContext(
        await historyBefore(previousAssistant, socket.data.user.id, data.conversationId),
        conversation.category,
      );
      acknowledge({ ok: true, requestId, replacedMessageId: previousAssistant._id.toString() });
      await runGeneration({
        io,
        socket,
        provider,
        activeGenerations,
        conversation,
        requestId,
        context,
        replacedMessageId: previousAssistant._id,
        cacheEnabled: false,
      });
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
