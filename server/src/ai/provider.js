import { env } from "../config/env.js";
import { MockAIProvider } from "./mock.provider.js";
import { OpenAIProvider } from "./openai.provider.js";

export function createAIProvider() {
  if (env.AI_PROVIDER === "openai") return new OpenAIProvider();
  return new MockAIProvider();
}
