import OpenAI from "openai";
import { env } from "../config/env.js";

export class OpenAIProvider {
  constructor(apiKey = env.OPENAI_API_KEY, model = env.OPENAI_MODEL) {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async *streamChat({ messages, signal }) {
    const stream = await this.client.chat.completions.create(
      {
        model: this.model,
        messages,
        stream: true,
        stream_options: { include_usage: true },
        max_completion_tokens: 2048,
      },
      { signal },
    );

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content;
      if (typeof token === "string" && token) yield token;
    }
  }
}
