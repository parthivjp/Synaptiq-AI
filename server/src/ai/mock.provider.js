export class MockAIProvider {
  constructor({ chunkSize = 12, delayMs = 8 } = {}) {
    this.chunkSize = chunkSize;
    this.delayMs = delayMs;
  }

  async *streamChat({ messages, signal }) {
    const prompt = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
    const response = `You said: ${prompt}`;
    for (let offset = 0; offset < response.length; offset += this.chunkSize) {
      if (signal?.aborted) throw new DOMException("Generation stopped.", "AbortError");
      if (this.delayMs > 0) {
        await new Promise((resolve, reject) => {
          const onAbort = () => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
            reject(new DOMException("Generation stopped.", "AbortError"));
          };
          const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
          }, this.delayMs);
          signal?.addEventListener("abort", onAbort, { once: true });
        });
      }
      if (signal?.aborted) throw new DOMException("Generation stopped.", "AbortError");
      yield response.slice(offset, offset + this.chunkSize);
    }
  }
}
