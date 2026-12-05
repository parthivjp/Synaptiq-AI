import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";

const authorizationSchema = z.string().regex(/^Bearer\s+\S+$/);

export function authenticate(req, res, next) {
  const authorization = authorizationSchema.safeParse(req.get("authorization"));
  if (!authorization.success) {
    return res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Authentication is required." },
    });
  }

  try {
    const token = authorization.data.slice("Bearer ".length).trim();
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (typeof payload === "string" || payload.type !== "access" || !payload.sub) {
      throw new Error("Invalid access token.");
    }
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch {
    return res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Access token is invalid or expired." },
    });
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "You do not have permission to access this resource." },
      });
    }
    next();
  };
}
