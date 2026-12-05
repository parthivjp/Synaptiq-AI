import { apiRequest, ApiError } from "../../lib/apiRequest.js";

export { ApiError };
let refreshPromise;

export async function authRequest(path, body) {
  return apiRequest(`/api/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = authRequest("refresh").finally(() => {
      refreshPromise = undefined;
    });
  }
  return refreshPromise;
}
