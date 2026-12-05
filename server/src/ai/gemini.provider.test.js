import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiProvider } from "./gemini.provider.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

function streamResponse(chunks) {
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
}

describe("GeminiProvider", () => {
  it("streams text and keeps system instructions separate from the conversation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        streamResponse([
          "da",
          'ta: {"candidates":[{"content":{"parts":[{"text":"Hello"}]}}]}\n\n',
          'data: {"candidates":[{"content":{"parts":[{"text":" there"}]}}]}\n\n',
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-test");
    const messages = [
      { role: "system", content: "Be helpful." },
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Welcome" },
    ];

    const tokens = [];
    for await (const token of provider.streamChat({ messages })) tokens.push(token);

    expect(tokens).toEqual(["Hello", " there"]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("/models/gemini-test:streamGenerateContent?alt=sse");
    expect(options.headers["x-goog-api-key"]).toBe("test-key");
    expect(url).not.toContain("test-key");
    expect(JSON.parse(options.body)).toEqual({
      systemInstruction: { parts: [{ text: "Be helpful." }] },
      contents: [
        { role: "user", parts: [{ text: "Hi" }] },
        { role: "model", parts: [{ text: "Welcome" }] },
      ],
      generationConfig: { maxOutputTokens: 2048 },
    });
  });

  it("maps invalid-key errors without exposing provider response details", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { status: "INVALID_ARGUMENT", message: "API key not valid." } }),
            { status: 400, headers: { "content-type": "application/json" } },
          ),
        ),
    );
    const provider = new GeminiProvider("test-key");

    await expect(async () => {
      for await (const _token of provider.streamChat({ messages: [{ role: "user", content: "Hi" }] })) {
        // Consume stream to trigger the request.
      }
    }).rejects.toMatchObject({ status: 400, code: "invalid_api_key" });
  });

  it("maps exhausted Gemini quota to a non-retryable quota error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), {
          status: 429,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const provider = new GeminiProvider("test-key");

    await expect(async () => {
      for await (const _token of provider.streamChat({ messages: [{ role: "user", content: "Hi" }] })) {
        // Consume stream to trigger the request.
      }
    }).rejects.toMatchObject({ status: 429, code: "insufficient_quota" });
  });
});
