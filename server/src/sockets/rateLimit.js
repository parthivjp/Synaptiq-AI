const windows = new Map();
const WINDOW_MS = 60_000;

export function allowSocketMessage(userId, address, now = Date.now()) {
  const keys = [`user:${userId}`, `ip:${address}`];
  const limits = [20, 30];

  for (let index = 0; index < keys.length; index += 1) {
    const timestamps = (windows.get(keys[index]) ?? []).filter((timestamp) => now - timestamp < WINDOW_MS);
    if (timestamps.length >= limits[index]) {
      windows.set(keys[index], timestamps);
      return false;
    }
    windows.set(keys[index], timestamps);
  }

  for (const key of keys) windows.get(key).push(now);
  return true;
}

export function clearSocketRateLimits() {
  windows.clear();
}
