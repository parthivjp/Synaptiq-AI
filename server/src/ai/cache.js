import { createHash } from "node:crypto";
import { LRUCache } from "lru-cache";

export const responseCache = new LRUCache({ max: 200, ttl: 5 * 60 * 1000 });

export function cacheKey(messages, providerName) {
  return createHash("sha256").update(JSON.stringify({ messages, providerName })).digest("hex");
}
