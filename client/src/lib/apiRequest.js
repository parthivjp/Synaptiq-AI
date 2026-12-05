const API_URL = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function parseApiResponse(response) {
  if (response.status === 204) return null;

  const body = await response.text();
  let data;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    throw new ApiError(
      `The API returned an invalid response (HTTP ${response.status}). Verify VITE_API_URL points to the Express API, not the Vercel website.`,
      response.status,
      "INVALID_API_RESPONSE",
    );
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error?.message ?? "The request could not be completed.",
      response.status,
      data?.error?.code ?? "API_REQUEST_FAILED",
    );
  }
  if (data === null) {
    throw new ApiError(
      "The API returned an empty response. Check the API URL and server logs.",
      response.status,
      "EMPTY_API_RESPONSE",
    );
  }
  return data;
}

export async function apiRequest(path, options) {
  if (!API_URL) {
    throw new ApiError(
      "The API URL is not configured. Set VITE_API_URL to your deployed Express API in Vercel, then redeploy.",
      0,
      "API_URL_NOT_CONFIGURED",
    );
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(
      "Could not reach the API. Check the server URL, server status, and allowed client origin.",
      0,
      "API_UNREACHABLE",
    );
  }
  return parseApiResponse(response);
}
