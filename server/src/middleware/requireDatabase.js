import mongoose from "mongoose";

export function requireDatabase(_req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database connection is unavailable.",
      },
    });
  }
  next();
}
