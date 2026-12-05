import cors from "cors";
import express from "express";
import mongoSanitize from "express-mongo-sanitize";
import helmet from "helmet";
import { env } from "./config/env.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "32kb" }));
  app.use((req, _res, next) => {
    for (const key of ["body", "params", "headers", "query"]) {
      if (req[key] && typeof req[key] === "object") mongoSanitize.sanitize(req[key]);
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "synaptiq-chatbot-api",
      database: env.MONGODB_URI ? "configured" : "not_configured",
    });
  });

  return app;
}
