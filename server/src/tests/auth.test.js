import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { RefreshSession, User } from "../modules/auth/model.js";
import { authCookies } from "../modules/auth/service.js";

const app = createApp();
const credentials = { email: "hello@example.com", password: "example-pass-123" };

function refreshToken(response) {
  const cookie = response.headers["set-cookie"].find((value) => value.startsWith("refreshToken="));
  return cookie?.split(";")[0];
}

describe("authentication routes", () => {
  it("signs up, protects the profile, rotates the refresh cookie, and logs out", async () => {
    const signup = await request(app).post("/api/auth/signup").send(credentials);
    expect(signup.status).toBe(201);
    expect(signup.body.user).toMatchObject({ email: credentials.email, role: "user" });
    expect(signup.body).not.toHaveProperty("refreshToken");
    const originalCookie = refreshToken(signup);
    expect(originalCookie).toBeDefined();
    expect(signup.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(signup.headers["set-cookie"][0]).toContain("SameSite=Strict");

    const profile = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${signup.body.accessToken}`);
    expect(profile.status).toBe(200);
    expect(profile.body.user.email).toBe(credentials.email);

    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", originalCookie);
    expect(rotated.status).toBe(200);
    const newCookie = refreshToken(rotated);
    expect(newCookie).not.toBe(originalCookie);

    const logout = await request(app).post("/api/auth/logout").set("Cookie", newCookie);
    expect(logout.status).toBe(204);
    const refresh = await request(app).post("/api/auth/refresh").set("Cookie", newCookie);
    expect(refresh.status).toBe(401);
  });

  it("rejects malformed, duplicate, and incorrect credentials", async () => {
    expect(
      (await request(app).post("/api/auth/signup").send({ email: "bad", password: "short" })).status,
    ).toBe(400);

    const first = await request(app).post("/api/auth/signup").send(credentials);
    expect(first.status).toBe(201);
    expect((await request(app).post("/api/auth/signup").send(credentials)).status).toBe(409);
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .send({ ...credentials, password: "wrong-password" })
      ).status,
    ).toBe(401);
  });

  it("revokes all active sessions when a rotated token is reused", async () => {
    const first = await request(app).post("/api/auth/signup").send(credentials);
    const oldCookie = refreshToken(first);
    const rotated = await request(app).post("/api/auth/refresh").set("Cookie", oldCookie);
    const currentCookie = refreshToken(rotated);

    const replay = await request(app).post("/api/auth/refresh").set("Cookie", oldCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("REFRESH_TOKEN_REUSE");

    const denied = await request(app).post("/api/auth/refresh").set("Cookie", currentCookie);
    expect(denied.status).toBe(401);
  });

  it("rejects unauthenticated profile access and stores only a hash of the refresh token", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const signup = await request(app).post("/api/auth/signup").send(credentials);
    const cookieValue = refreshToken(signup).slice("refreshToken=".length);
    const session = await RefreshSession.findOne().select("+tokenHash");
    expect(session.tokenHash).not.toBe(cookieValue);
    expect(await User.countDocuments()).toBe(1);
    expect(authCookies.clearSessionCookie().options.httpOnly).toBe(true);
  });

  it("validates refresh and logout requests and rejects malformed authorization headers", async () => {
    expect((await request(app).post("/api/auth/refresh").query({ extra: "value" })).status).toBe(400);
    expect((await request(app).post("/api/auth/logout").send({ unexpected: true })).status).toBe(400);
    expect(
      (await request(app).get("/api/auth/me").set("Authorization", "Bearer token with spaces")).status,
    ).toBe(401);
  });

  it("returns a unique server-generated request ID in headers and error responses", async () => {
    const response = await request(app).post("/api/auth/login").send(credentials);
    const requestId = response.headers["x-request-id"];
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.body.requestId).toBe(requestId);
  });

  it("rejects absent, malformed, expired, and orphaned refresh sessions", async () => {
    expect((await request(app).post("/api/auth/refresh")).status).toBe(401);
    expect(
      (await request(app).post("/api/auth/refresh").set("Cookie", "refreshToken=not-a-jwt")).status,
    ).toBe(401);

    const expiredSignup = await request(app)
      .post("/api/auth/signup")
      .send({ ...credentials, email: "expired@example.com" });
    const expiredCookie = refreshToken(expiredSignup);
    const expiredUser = await User.findOne({ email: "expired@example.com" });
    await RefreshSession.updateOne({ userId: expiredUser._id }, { expiresAt: new Date(Date.now() - 1_000) });
    expect((await request(app).post("/api/auth/refresh").set("Cookie", expiredCookie)).status).toBe(401);

    const orphanSignup = await request(app)
      .post("/api/auth/signup")
      .send({ ...credentials, email: "orphan@example.com" });
    const orphanCookie = refreshToken(orphanSignup);
    const orphanUser = await User.findOne({ email: "orphan@example.com" });
    const session = await RefreshSession.findOne({ userId: orphanUser._id });
    await User.deleteOne({ _id: session.userId });
    expect((await request(app).post("/api/auth/refresh").set("Cookie", orphanCookie)).status).toBe(401);
    expect((await RefreshSession.findById(session._id)).revokedAt).not.toBeNull();
  });

  it("handles logout with an unrecognized cookie and an unavailable profile account", async () => {
    expect((await request(app).post("/api/auth/logout").set("Cookie", "refreshToken=not-a-jwt")).status).toBe(
      204,
    );

    const signup = await request(app).post("/api/auth/signup").send(credentials);
    await User.deleteOne({ email: credentials.email });
    const profile = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${signup.body.accessToken}`);
    expect(profile.status).toBe(401);
    expect(profile.body.error.code).toBe("UNAUTHORIZED");
  });
});
