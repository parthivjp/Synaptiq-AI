import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { io as createClient } from "socket.io-client";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { MockAIProvider } from "../ai/mock.provider.js";
import { Message } from "../modules/conversations/model.js";
import { clearSocketRateLimits } from "../sockets/rateLimit.js";
import { createSocketServer } from "../sockets/index.js";

const app = createApp();
const clients = [];
let ioServer;
let httpServer;
let origin;

async function startSocketServer(provider = new MockAIProvider({ chunkSize: 8, delayMs: 8 })) {
  httpServer = createServer(app);
  ioServer = createSocketServer(httpServer, { provider });
  httpServer.listen(0, "127.0.0.1");
  await once(httpServer, "listening");
  origin = `http://127.0.0.1:${httpServer.address().port}`;
}

async function createUserAndConversation(email) {
  const signup = await request(app).post("/api/auth/signup").send({
    email,
    password: "example-pass-123",
  });
  const conversation = await request(app)
    .post("/api/conversations")
    .set("Authorization", `Bearer ${signup.body.accessToken}`)
    .send({});
  return {
    token: signup.body.accessToken,
    conversationId: conversation.body.conversation.id,
  };
}

async function connect(token) {
  const socket = createClient(origin, {
    auth: token ? { token } : {},
    transports: ["websocket"],
    reconnection: false,
    timeout: 3000,
  });
  clients.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}

function acknowledge(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function socketEvent(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

async function joinConversation(socket, conversationId) {
  return acknowledge(socket, "chat:join", { conversationId });
}

afterEach(async () => {
  for (const socket of clients.splice(0)) socket.disconnect();
  await new Promise((resolve) => {
    if (ioServer) ioServer.close(resolve);
    else resolve();
  });
  ioServer = undefined;
  httpServer = undefined;
  clearSocketRateLimits();
});

describe("Socket.io chat", () => {
  it("requires a valid JWT and only joins conversations owned by the user", async () => {
    await startSocketServer();
    await expect(connect()).rejects.toThrow("Unauthorized");

    const owner = await createUserAndConversation("socket-owner@example.com");
    const other = await createUserAndConversation("socket-other@example.com");
    const socket = await connect(owner.token);
    expect(await joinConversation(socket, other.conversationId)).toMatchObject({ ok: false });
    expect(await joinConversation(socket, owner.conversationId)).toMatchObject({ ok: true });
  });

  it("streams deterministic tokens and persists the completed assistant response", async () => {
    await startSocketServer();
    const user = await createUserAndConversation("stream@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);

    const tokens = [];
    socket.on("chat:token", ({ token }) => tokens.push(token));
    const completed = socketEvent(socket, "chat:done");
    const requestId = randomUUID();
    const accepted = await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId,
      content: "hello world",
    });

    expect(accepted.ok).toBe(true);
    const result = await completed;
    expect(tokens.length).toBeGreaterThan(1);
    expect(result.message.content).toBe("You said: hello world");
    expect(await Message.countDocuments({ conversationId: user.conversationId, role: "assistant" })).toBe(1);
  });

  it("stops an active generation without persisting an incomplete assistant message", async () => {
    await startSocketServer(new MockAIProvider({ chunkSize: 4, delayMs: 20 }));
    const user = await createUserAndConversation("stop@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);

    const firstToken = socketEvent(socket, "chat:token");
    const stopped = socketEvent(socket, "chat:stopped");
    const requestId = randomUUID();
    const accepted = await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId,
      content: "a long prompt ".repeat(80),
    });
    expect(accepted.ok).toBe(true);
    await firstToken;
    expect(await acknowledge(socket, "chat:stop", { requestId })).toMatchObject({ ok: true });
    await stopped;
    expect(await Message.countDocuments({ conversationId: user.conversationId, role: "assistant" })).toBe(0);
  });

  it("regenerates only the latest assistant response and replaces it on completion", async () => {
    await startSocketServer(new MockAIProvider({ chunkSize: 10, delayMs: 1 }));
    const user = await createUserAndConversation("regenerate@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);

    const firstDone = socketEvent(socket, "chat:done");
    await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId: randomUUID(),
      content: "write a short poem",
    });
    const firstResponse = await firstDone;

    const nextDone = socketEvent(socket, "chat:done");
    const requestId = randomUUID();
    const accepted = await acknowledge(socket, "chat:regenerate", {
      conversationId: user.conversationId,
      assistantMessageId: firstResponse.message.id,
      requestId,
    });
    expect(accepted).toMatchObject({ ok: true, replacedMessageId: firstResponse.message.id });
    const regenerated = await nextDone;
    expect(regenerated.replacedMessageId).toBe(firstResponse.message.id);
    expect(regenerated.message.id).not.toBe(firstResponse.message.id);
    expect(await Message.countDocuments({ conversationId: user.conversationId, role: "assistant" })).toBe(1);

    const stale = await acknowledge(socket, "chat:regenerate", {
      conversationId: user.conversationId,
      assistantMessageId: firstResponse.message.id,
      requestId: randomUUID(),
    });
    expect(stale.ok).toBe(false);
  });

  it("returns a safe provider failure and allows a reconnect with the same access token", async () => {
    const failingProvider = {
      streamChat() {
        return {
          [Symbol.asyncIterator]() {
            return {
              next: async () => {
                throw new Error("private provider details");
              },
            };
          },
        };
      },
    };
    await startSocketServer(failingProvider);
    const user = await createUserAndConversation("failure@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);
    const failure = socketEvent(socket, "chat:error");

    const accepted = await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId: randomUUID(),
      content: "fail",
    });
    expect(accepted.ok).toBe(true);
    const error = await failure;
    expect(error).toMatchObject({ code: "AI_GENERATION_FAILED" });
    expect(error.message).not.toContain("private provider details");

    const reconnected = socketEvent(socket, "connect");
    socket.disconnect();
    socket.connect();
    await reconnected;
    expect(socket.connected).toBe(true);
  });

  it("reports an OpenAI credential error safely without retrying it", async () => {
    let attempts = 0;
    const invalidKeyProvider = {
      streamChat() {
        return {
          [Symbol.asyncIterator]() {
            return {
              next: async () => {
                attempts += 1;
                const error = new Error("private provider details");
                error.status = 401;
                error.code = "invalid_api_key";
                throw error;
              },
            };
          },
        };
      },
    };
    await startSocketServer(invalidKeyProvider);
    const user = await createUserAndConversation("invalid-key@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);
    const failure = socketEvent(socket, "chat:error");

    await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId: randomUUID(),
      content: "test provider credentials",
    });
    const error = await failure;

    expect(attempts).toBe(1);
    expect(error.message).toContain("credentials");
    expect(error.message).not.toContain("private provider details");
  });

  it("reports exhausted OpenAI credits instead of mislabeling them as a rate limit", async () => {
    let attempts = 0;
    const exhaustedProvider = {
      streamChat() {
        return {
          [Symbol.asyncIterator]() {
            return {
              next: async () => {
                attempts += 1;
                const error = new Error("private provider details");
                error.status = 429;
                error.code = "credit_balance_exhausted";
                throw error;
              },
            };
          },
        };
      },
    };
    await startSocketServer(exhaustedProvider);
    const user = await createUserAndConversation("exhausted-credits@example.com");
    const socket = await connect(user.token);
    await joinConversation(socket, user.conversationId);
    const failure = socketEvent(socket, "chat:error");

    await acknowledge(socket, "chat:send", {
      conversationId: user.conversationId,
      requestId: randomUUID(),
      content: "test exhausted credits",
    });
    const error = await failure;

    expect(attempts).toBe(1);
    expect(error.message).toContain("no remaining credits");
    expect(error.message).not.toContain("rate-limiting");
    expect(error.message).not.toContain("private provider details");
  });
});
