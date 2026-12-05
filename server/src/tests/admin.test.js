import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { User } from "../modules/auth/model.js";
import { Conversation, Message } from "../modules/conversations/model.js";
import { Feedback } from "../modules/feedback/model.js";

const app = createApp();

async function signup(email) {
  const response = await request(app).post("/api/auth/signup").send({
    email,
    password: "example-pass-123",
  });
  return response.body.accessToken;
}

describe("admin analytics", () => {
  it("restricts access to admins and returns aggregated metrics", async () => {
    const userToken = await signup("analytics-user@example.com");
    expect(
      (await request(app).get("/api/admin/analytics").set("Authorization", `Bearer ${userToken}`)).status,
    ).toBe(403);

    await signup("analytics-admin@example.com");
    await User.updateOne({ email: "analytics-admin@example.com" }, { role: "admin" });
    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "analytics-admin@example.com", password: "example-pass-123" });
    const adminToken = adminLogin.body.accessToken;
    const user = await User.findOne({ email: "analytics-user@example.com" });
    const conversation = await Conversation.create({ userId: user._id, title: "Metrics" });
    const now = new Date();
    const [userMessage, assistantMessage] = await Message.create([
      {
        conversationId: conversation._id,
        userId: user._id,
        role: "user",
        content: "Question",
        tokenUsage: { input: 5, output: 0 },
        createdAt: now,
      },
      {
        conversationId: conversation._id,
        userId: user._id,
        role: "assistant",
        content: "Answer",
        tokenUsage: { input: 0, output: 2 },
        responseTimeMs: 145,
        createdAt: now,
      },
    ]);
    await Feedback.create({
      userId: user._id,
      conversationId: conversation._id,
      messageId: assistantMessage._id,
      rating: "up",
    });

    const response = await request(app)
      .get("/api/admin/analytics?days=7")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      periodDays: 7,
      totals: {
        users: 2,
        conversations: 1,
        messages: 2,
        averageResponseTimeMs: 145,
        tokenUsage: { input: 5, output: 2 },
      },
      ratings: { up: 1, down: 0 },
    });
    expect(response.body.daily[0]).toMatchObject({
      messageCount: 2,
      activeUsers: 1,
      inputTokens: 5,
      outputTokens: 2,
    });
    expect(userMessage.role).toBe("user");
    expect(
      (await request(app).get("/api/admin/analytics?days=3").set("Authorization", `Bearer ${adminToken}`))
        .status,
    ).toBe(400);
  });
});
