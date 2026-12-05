import { apiRequest } from "../../lib/apiRequest.js";

export async function chatRequest(path, token, options = {}) {
  return apiRequest(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
}
