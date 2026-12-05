import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshSession } from "./api.js";

afterEach(() => vi.unstubAllGlobals());

describe("refreshSession", () => {
  it("shares one in-flight refresh request across concurrent callers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ accessToken: "access-token" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([refreshSession(), refreshSession()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
