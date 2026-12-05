import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";

if (process.env.NODE_ENV !== "test") {
  dotenv.config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
    MONGODB_URI: z.string().optional(),
    JWT_ACCESS_SECRET: z.string().min(32).default("development-access-secret-change-before-deploy"),
    JWT_REFRESH_SECRET: z.string().min(32).default("development-refresh-secret-change-before-deploy"),
    ACCESS_TOKEN_TTL: z.string().default("15m"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    COOKIE_SECURE: z
      .string()
      .default("false")
      .transform((value) => value === "true"),
    COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("strict"),
    AI_PROVIDER: z.enum(["mock", "openai", "gemini"]).default("mock"),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default("gpt-4o-mini"),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
    AI_TIMEOUT_MS: z.coerce.number().positive().default(60_000),
  })
  .superRefine((config, context) => {
    if (config.COOKIE_SAME_SITE === "none" && !config.COOKIE_SECURE) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["COOKIE_SECURE"],
        message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE=none.",
      });
    }
    if (config.AI_PROVIDER === "openai" && !config.OPENAI_API_KEY) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OPENAI_API_KEY"],
        message: "OPENAI_API_KEY is required when AI_PROVIDER=openai.",
      });
    }
    if (config.AI_PROVIDER === "gemini" && !config.GEMINI_API_KEY) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GEMINI_API_KEY"],
        message: "GEMINI_API_KEY is required when AI_PROVIDER=gemini.",
      });
    }
    if (config.NODE_ENV === "production") {
      for (const secret of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"]) {
        if (!process.env[secret] || process.env[secret].length < 32) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: [secret],
            message: `${secret} must be configured with at least 32 characters in production.`,
          });
        }
      }
      if (!config.MONGODB_URI) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["MONGODB_URI"],
          message: "MONGODB_URI is required in production.",
        });
      }
      if (!config.COOKIE_SECURE) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["COOKIE_SECURE"],
          message: "COOKIE_SECURE must be true in production.",
        });
      }
    }
  });

export const env = envSchema.parse(process.env);
