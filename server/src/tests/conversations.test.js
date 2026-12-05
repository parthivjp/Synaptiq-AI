import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Message } from "../modules/conversations/model.js";

const app = createApp();

async function createUser(email) {
  const response = await request(app).post("/api/auth/signup").send({
    email,
    password: "example-pass-123",
  });
  return { token: response.body.accessToken };
}

function withAuth(token) {
  return {
    get: (path) => request(app).get(path).set("Authorization", `Bearer ${token}`),
    post: (path) => request(app).post(path).set("Authorization", `Bearer ${token}`),
    patch: (path) => request(app).patch(path).set("Authorization", `Bearer ${token}`),
    delete: (path) => request(app).delete(path).set("Authorization", `Bearer ${token}`),
  };
}

describe("conversation and message routes", () => {
  it("creates a conversation, stores messages, and auto-titles from its first message", async () => {
    const user = await createUser("owner@example.com");
    const created = await withAuth(user.token).post("/api/conversations").send({ category: "creative" });
    expect(created.status).toBe(201);
    expect(created.body.conversation).toMatchObject({
      title: "New conversation",
      category: "creative",
    });

    const id = created.body.conversation.id;
    const message = await withAuth(user.token)
      .post(`/api/conversations/${id}/messages`)
      .send({ content: "  Help me write a story about the ocean.  " });
    expect(message.status).toBe(201);
    expect(message.body.message).toMatchObject({
      role: "user",
      content: "Help me write a story about the ocean.",
    });
    expect(message.body.conversation.title).toBe("Help me write a story about the ocean.");

    const history = await withAuth(user.token).get(`/api/conversations/${id}/messages`);
    expect(history.body.items).toHaveLength(1);
    expect(await Message.countDocuments({ conversationId: id })).toBe(1);
  });

  it("supports rename, delete, cursor pagination, and message cleanup", async () => {
    const user = await createUser("pagination@example.com");
    const ids = [];
    for (let index = 0; index < 3; index += 1) {
      const created = await withAuth(user.token).post("/api/conversations").send({});
      ids.push(created.body.conversation.id);
      await withAuth(user.token)
        .post(`/api/conversations/${created.body.conversation.id}/messages`)
        .send({ content: `Message ${index}` });
    }

    const firstPage = await withAuth(user.token).get("/api/conversations?limit=2");
    expect(firstPage.body.items).toHaveLength(2);
    expect(firstPage.body.nextCursor).toBeTruthy();
    const secondPage = await withAuth(user.token).get(
      `/api/conversations?limit=2&cursor=${encodeURIComponent(firstPage.body.nextCursor)}`,
    );
    expect(secondPage.body.items).toHaveLength(1);

    const renamed = await withAuth(user.token)
      .patch(`/api/conversations/${ids[0]}`)
      .send({ title: "A new title" });
    expect(renamed.body.conversation.title).toBe("A new title");

    const deleted = await withAuth(user.token).delete(`/api/conversations/${ids[0]}`);
    expect(deleted.status).toBe(204);
    expect(await Message.countDocuments({ conversationId: ids[0] })).toBe(0);
  });

  it("rejects unauthenticated, malformed, and cross-user conversation requests", async () => {
    const owner = await createUser("private@example.com");
    const stranger = await createUser("stranger@example.com");
    const created = await withAuth(owner.token).post("/api/conversations").send({});
    const id = created.body.conversation.id;

    expect((await request(app).get("/api/conversations")).status).toBe(401);
    expect((await withAuth(stranger.token).get(`/api/conversations/${id}`)).status).toBe(404);
    expect((await withAuth(owner.token).get("/api/conversations/not-an-id")).status).toBe(400);
    expect(
      (await withAuth(owner.token).post(`/api/conversations/${id}/messages`).send({ content: "" })).status,
    ).toBe(400);
    expect(
      (await withAuth(stranger.token).post(`/api/conversations/${id}/messages`).send({ content: "hello" }))
        .status,
    ).toBe(404);
  });
});
