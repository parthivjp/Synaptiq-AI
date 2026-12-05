import { env } from "../config/env.js";
import { GeminiProvider } from "./gemini.provider.js";
import { MockAIProvider } from "./mock.provider.js";
import { OpenAIProvider } from "./openai.provider.js";

export function createAIProvider() {
  if (env.AI_PROVIDER === "openai") return new OpenAIProvider();
  if (env.AI_PROVIDER === "gemini") return new GeminiProvider();
  return new MockAIProvider();
}
