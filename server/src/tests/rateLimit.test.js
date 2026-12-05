import { beforeEach, describe, expect, it } from "vitest";
import { allowSocketMessage, clearSocketRateLimits } from "../sockets/rateLimit.js";

describe("socket message rate limits", () => {
  beforeEach(() => clearSocketRateLimits());

  it("limits both an individual user and the source IP within a rolling minute", () => {
    for (let count = 0; count < 20; count += 1) {
      expect(allowSocketMessage("user-1", "192.0.2.1", 1_000)).toBe(true);
    }
    expect(allowSocketMessage("user-1", "192.0.2.1", 1_000)).toBe(false);

    for (let count = 0; count < 10; count += 1) {
      expect(allowSocketMessage("user-2", "192.0.2.1", 1_000)).toBe(true);
    }
    expect(allowSocketMessage("user-2", "192.0.2.1", 1_000)).toBe(false);
    expect(allowSocketMessage("user-2", "192.0.2.2", 1_000)).toBe(true);
  });

  it("allows messages again after the rate window expires", () => {
    for (let count = 0; count < 20; count += 1) {
      allowSocketMessage("user-1", "192.0.2.1", 1_000);
    }
    expect(allowSocketMessage("user-1", "192.0.2.1", 61_001)).toBe(true);
  });
});
