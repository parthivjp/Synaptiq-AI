import { describe, expect, it } from "vitest";
import { parseApiResponse } from "./apiRequest.js";

describe("parseApiResponse", () => {
  it("explains when a deployment returns a non-JSON page instead of an API response", async () => {
    const response = new Response("<!doctype html><title>Not found</title>", {
      status: 404,
      headers: { "Content-Type": "text/html" },
    });

    await expect(parseApiResponse(response)).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "INVALID_API_RESPONSE",
      message: expect.stringContaining("VITE_API_URL"),
    });
  });

  it("rejects empty success responses while accepting intentional no-content responses", async () => {
    await expect(parseApiResponse(new Response("", { status: 200 }))).rejects.toMatchObject({
      code: "EMPTY_API_RESPONSE",
    });
    await expect(parseApiResponse(new Response(null, { status: 204 }))).resolves.toBeNull();
  });

  it("preserves structured API errors", async () => {
    const response = Response.json(
      { error: { code: "EMAIL_IN_USE", message: "This email is already registered." } },
      { status: 409 },
    );

    await expect(parseApiResponse(response)).rejects.toMatchObject({
      status: 409,
      code: "EMAIL_IN_USE",
      message: "This email is already registered.",
    });
  });
});
