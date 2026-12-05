const API_URL = import.meta.env.VITE_API_URL ?? "";

export async function chatRequest(path, token, options = {}) {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.message ?? "The request could not be completed.");
    error.status = response.status;
    error.code = data.error?.code;
    throw error;
  }
  return data;
}
