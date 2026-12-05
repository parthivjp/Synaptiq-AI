import { env } from "../config/env.js";

function providerError(response, payload) {
  const details = payload?.error?.details ?? [];
  const status = payload?.error?.status ?? "";
  const message = payload?.error?.message ?? "";
  const reason = details.find((detail) => detail.reason)?.reason ?? "";
  const error = new Error("Gemini request failed.");
  error.status = response.status;

  if (
    response.status === 401 ||
    response.status === 403 ||
    (status === "INVALID_ARGUMENT" && /api key/i.test(message))
  ) {
    error.code = "invalid_api_key";
  } else if (status === "RESOURCE_EXHAUSTED" || reason === "QUOTA_EXCEEDED") {
    error.code = "insufficient_quota";
  } else if (
    response.status === 404 ||
    status === "NOT_FOUND" ||
    /models?\/.*not found|model .*not found/i.test(message)
  ) {
    error.code = "model_not_found";
  } else {
    error.code = status || "gemini_api_error";
  }
  return error;
}

function parseEvent(block) {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n");
  if (!data || data === "[DONE]") return [];

  const payload = JSON.parse(data);
  if (payload.error) {
    const error = new Error("Gemini streaming request failed.");
    error.code = payload.error.status ?? "gemini_api_error";
    throw error;
  }
  return (payload.candidates ?? [])
    .flatMap((candidate) => candidate.content?.parts ?? [])
    .map((part) => part.text)
    .filter((text) => typeof text === "string" && text.length > 0);
}

export class GeminiProvider {
  constructor(apiKey = env.GEMINI_API_KEY, model = env.GEMINI_MODEL) {
    this.apiKey = apiKey;
    this.model = model;
  }

  async *streamChat({ messages, signal }) {
    const systemInstruction = messages.find((message) => message.role === "system")?.content;
    const contents = messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:streamGenerateContent?alt=sse`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
        contents,
        generationConfig: { maxOutputTokens: 2048 },
      }),
      signal,
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => undefined);
      throw providerError(response, payload);
    }
    if (!response.body) throw new Error("Gemini response did not include a stream.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          for (const text of parseEvent(block)) yield text;
        }
        if (done) {
          if (buffer.trim()) {
            for (const text of parseEvent(buffer)) yield text;
          }
          break;
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
