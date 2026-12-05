import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { RefreshSession, User } from "./model.js";

const cookieName = "refreshToken";

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function tokensMatch(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function createRefreshToken(userId, jti, expiresAt) {
  return jwt.sign({ sub: userId, jti, rid: randomUUID(), type: "refresh" }, env.JWT_REFRESH_SECRET, {
    expiresIn: Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  });
}

function createAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role, type: "access" }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    preferences: user.preferences,
  };
}

function createSessionCookie(token) {
  return {
    name: cookieName,
    value: token,
    options: {
      httpOnly: true,
      secure: env.COOKIE_SECURE || env.NODE_ENV === "production",
      sameSite: env.COOKIE_SAME_SITE,
      path: "/api/auth",
      maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    },
  };
}

function clearSessionCookie() {
  const cookie = createSessionCookie("");
  return { name: cookieName, options: { ...cookie.options, maxAge: 0 } };
}

async function issueSession(user, existingSession) {
  const now = new Date();
  const expiresAt =
    existingSession?.expiresAt ?? new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 86400000);
  const jti = existingSession?.jti ?? randomUUID();
  const refreshToken = createRefreshToken(user._id.toString(), jti, expiresAt);
  const tokenHash = hashToken(refreshToken);

  if (existingSession) {
    const updated = await RefreshSession.updateOne(
      {
        _id: existingSession._id,
        tokenHash: existingSession.tokenHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { tokenHash } },
    );
    if (updated.modifiedCount !== 1) {
      await RefreshSession.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
      const error = new Error("Refresh token reuse detected; all sessions have been revoked.");
      error.status = 401;
      error.code = "REFRESH_TOKEN_REUSE";
      throw error;
    }
  } else {
    await RefreshSession.create({ userId: user._id, jti, tokenHash, expiresAt });
  }

  return {
    accessToken: createAccessToken(user),
    refreshCookie: createSessionCookie(refreshToken),
    user: publicUser(user),
  };
}

export async function signup({ email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ email, passwordHash });
  return issueSession(user);
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    const error = new Error("Email or password is incorrect.");
    error.status = 401;
    error.code = "INVALID_CREDENTIALS";
    throw error;
  }
  return issueSession(user);
}

export async function rotateRefreshToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    const error = new Error("Refresh token is invalid or expired.");
    error.status = 401;
    error.code = "INVALID_REFRESH_TOKEN";
    throw error;
  }

  if (typeof payload === "string" || payload.type !== "refresh" || !payload.sub || !payload.jti) {
    const error = new Error("Refresh token is invalid.");
    error.status = 401;
    error.code = "INVALID_REFRESH_TOKEN";
    throw error;
  }

  const session = await RefreshSession.findOne({ jti: payload.jti }).select("+tokenHash");
  if (!session) {
    const error = new Error("Refresh session is no longer available.");
    error.status = 401;
    error.code = "INVALID_REFRESH_TOKEN";
    throw error;
  }

  const presentedHash = hashToken(token);
  if (
    session.revokedAt ||
    session.userId.toString() !== payload.sub ||
    !tokensMatch(session.tokenHash, presentedHash)
  ) {
    await RefreshSession.updateMany({ userId: session.userId, revokedAt: null }, { revokedAt: new Date() });
    const error = new Error("Refresh token reuse detected; all sessions have been revoked.");
    error.status = 401;
    error.code = "REFRESH_TOKEN_REUSE";
    throw error;
  }

  if (session.expiresAt <= new Date()) {
    session.revokedAt = new Date();
    await session.save();
    const error = new Error("Refresh session has expired.");
    error.status = 401;
    error.code = "INVALID_REFRESH_TOKEN";
    throw error;
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    session.revokedAt = new Date();
    await session.save();
    const error = new Error("Refresh session user no longer exists.");
    error.status = 401;
    error.code = "INVALID_REFRESH_TOKEN";
    throw error;
  }

  const result = await issueSession(user, session);
  return result;
}

export async function revokeRefreshToken(token) {
  const payload = jwt.decode(token);
  if (!payload || typeof payload === "string" || !payload.jti) return;

  const session = await RefreshSession.findOne({ jti: payload.jti }).select("+tokenHash");
  if (session && tokensMatch(session.tokenHash, hashToken(token)) && !session.revokedAt) {
    session.revokedAt = new Date();
    await session.save();
  }
}

export async function getUserById(userId) {
  return User.findById(userId).select("-passwordHash");
}

export const authCookies = { clearSessionCookie };
