import { describe, expect, it } from "vitest";
import { buildContext, estimateTokens } from "./contextBuilder.js";

describe("buildContext", () => {
  it("keeps a category system prompt first and trims older messages to budget", () => {
    const messages = [
      { role: "user", content: "old".repeat(400) },
      { role: "assistant", content: "older response".repeat(30) },
      { role: "user", content: "latest question" },
    ];

    const context = buildContext(messages, "professional", 80);

    expect(context[0].role).toBe("system");
    expect(context[0].content).toContain("professional assistant");
    expect(context.at(-1)).toEqual({ role: "user", content: "latest question" });
    expect(context.filter((message) => message.role === "system")).toHaveLength(1);
    expect(context.reduce((sum, message) => sum + estimateTokens(message.content), 0)).toBeLessThanOrEqual(
      80,
    );
  });

  it("falls back to the casual prompt for unknown categories", () => {
    expect(buildContext([], "unknown")[0].content).toContain("warm, clear");
  });
});
