import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { Conversation, Message } from "../modules/conversations/model.js";
import { Feedback } from "../modules/feedback/model.js";

const app = createApp();

async function createUser(email) {
  const response = await request(app).post("/api/auth/signup").send({
    email,
    password: "example-pass-123",
  });
  return response.body.accessToken;
}

function authorized(token) {
  return {
    get: (path) => request(app).get(path).set("Authorization", `Bearer ${token}`),
    post: (path) => request(app).post(path).set("Authorization", `Bearer ${token}`),
    patch: (path) => request(app).patch(path).set("Authorization", `Bearer ${token}`),
  };
}

describe("preferences and response feedback", () => {
  it("reads and updates validated user preferences", async () => {
    const token = await createUser("settings@example.com");
    const profile = await authorized(token).get("/api/users/me");
    expect(profile.status).toBe(200);
    expect(profile.body.user.preferences).toMatchObject({
      theme: "system",
      chatbotName: "Synaptiq AI",
    });

    const saved = await authorized(token).patch("/api/users/me/preferences").send({
      theme: "light",
      chatbotName: "Quill",
    });
    expect(saved.status).toBe(200);
    expect(saved.body.user.preferences).toMatchObject({ theme: "light", chatbotName: "Quill" });
    expect((await authorized(token).patch("/api/users/me/preferences").send({ theme: "sepia" })).status).toBe(
      400,
    );
    expect((await request(app).get("/api/users/me")).status).toBe(401);
  });

  it("stores an owner-only response rating and exposes it in message history", async () => {
    const token = await createUser("rating-owner@example.com");
    const otherToken = await createUser("rating-other@example.com");
    const created = await authorized(token).post("/api/conversations").send({});
    const conversationId = created.body.conversation.id;
    const userMessage = await authorized(token)
      .post(`/api/conversations/${conversationId}/messages`)
      .send({ content: "Question" });
    const assistant = await Message.create({
      conversationId,
      userId: (await Conversation.findById(conversationId)).userId,
      role: "assistant",
      content: "Answer",
    });

    const payload = { conversationId, messageId: assistant._id.toString(), rating: "up" };
    const rating = await authorized(token).post("/api/feedback").send(payload);
    expect(rating.status).toBe(200);
    expect(rating.body.feedback.rating).toBe("up");
    await authorized(token)
      .post("/api/feedback")
      .send({ ...payload, rating: "down" });
    expect(await Feedback.countDocuments({ messageId: assistant._id })).toBe(1);

    const history = await authorized(token).get(`/api/conversations/${conversationId}/messages`);
    expect(history.body.items.find((item) => item.id === assistant._id.toString()).feedback).toBe("down");
    expect((await authorized(otherToken).post("/api/feedback").send(payload)).status).toBe(404);
    expect(
      (
        await authorized(token)
          .post("/api/feedback")
          .send({ ...payload, messageId: userMessage.body.message.id })
      ).status,
    ).toBe(404);
    expect(
      (
        await authorized(token)
          .post("/api/feedback")
          .send({ ...payload, rating: "neutral" })
      ).status,
    ).toBe(400);
  });
});
