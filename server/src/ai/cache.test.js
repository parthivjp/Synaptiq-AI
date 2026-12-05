import { afterEach, describe, expect, it } from "vitest";
import { cacheKey, responseCache } from "./cache.js";

afterEach(() => responseCache.clear());

describe("AI response cache", () => {
  it("reuses identical context/provider keys and separates different contexts or providers", () => {
    const context = [{ role: "user", content: "Hello" }];
    const key = cacheKey(context, "MockAIProvider");

    responseCache.set(key, "Hi there.");

    expect(responseCache.get(cacheKey(context, "MockAIProvider"))).toBe("Hi there.");
    expect(cacheKey(context, "OpenAIProvider")).not.toBe(key);
    expect(cacheKey([{ role: "user", content: "Goodbye" }], "MockAIProvider")).not.toBe(key);
  });
});
