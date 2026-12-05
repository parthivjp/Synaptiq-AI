const API_URL = import.meta.env.VITE_API_URL ?? "";
let refreshPromise;

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function authRequest(path, body) {
  const response = await fetch(`${API_URL}/api/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 204) return null;

  const data = await response.json();
  if (!response.ok) {
    throw new ApiError(
      data.error?.message ?? "The request could not be completed.",
      response.status,
      data.error?.code,
    );
  }
  return data;
}

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = authRequest("refresh").finally(() => {
      refreshPromise = undefined;
    });
  }
  return refreshPromise;
}
