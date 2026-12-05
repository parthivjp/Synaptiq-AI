import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import { rateLimit } from "express-rate-limit";
import mongoSanitize from "express-mongo-sanitize";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { requestId } from "./middleware/requestId.js";
import { authRouter } from "./modules/auth/routes.js";
import { conversationsRouter } from "./modules/conversations/routes.js";
import { usersRouter } from "./modules/users/routes.js";
import { feedbackRouter } from "./modules/feedback/routes.js";
import { adminRouter } from "./modules/admin/routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  app.use((req, _res, next) => {
    for (const key of ["body", "params", "headers", "query"]) {
      if (req[key] && typeof req[key] === "object") mongoSanitize.sanitize(req[key]);
    }
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    }),
  );

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "synaptiq-chatbot-api",
      database: env.MONGODB_URI ? "configured" : "not_configured",
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/conversations", conversationsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/feedback", feedbackRouter);
  app.use("/api/admin", adminRouter);
  app.use(errorHandler);
  return app;
}
