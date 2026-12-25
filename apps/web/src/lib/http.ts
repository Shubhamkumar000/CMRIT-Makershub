// Low-level HTTP client shared by every feature's api.ts.
// The API is always reached on the same origin at /api: Vite proxies it in development (see vite.config.ts) and
// Vercel rewrites it to Render in production (see vercel.json). Same-origin requests keep the httpOnly session
// cookie first-party. Deliberately not configurable: calling the API on another origin would break sessions.
export const API_BASE_URL = "/api";

// Dispatched when the API says the session is no longer valid, so the auth state can reset.
export const SESSION_EXPIRED_EVENT = "makershub:session-expired";

type ErrorBody = { message?: string; code?: string; errors?: Array<{ path?: string; msg?: string }> };

// An API error carrying the server's message, code and per-field errors.
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly fieldErrors: Array<{ path?: string; msg?: string }> = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Turns an error response body into the most useful message for the user.
export const getErrorMessage = (body: ErrorBody, status: number): string => {
  const validationMessage = Array.isArray(body.errors) && body.errors.length > 0 ? body.errors[0]?.msg : null;
  return validationMessage || body.message || `HTTP error! status: ${status}`;
};

const toApiError = async (response: Response) => {
  const body: ErrorBody = await response.json().catch(() => ({}));
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  return new ApiError(getErrorMessage(body, response.status), response.status, body.code, body.errors ?? []);
};

// JSON request with the session cookie. Throws an ApiError carrying the server's message on failure.
export const apiRequest = async (endpoint: string, options: RequestInit = {}) => {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  if (!response.ok) throw await toApiError(response);
  return response.json();
};

// Multipart upload of a single file under `fieldName`.
export const uploadRequest = async (endpoint: string, file: File, fieldName: string, fallbackMessage?: string) => {
  const formData = new FormData();
  formData.append(fieldName, file);
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) {
    const error = await toApiError(response);
    throw new ApiError(error.message || fallbackMessage || "Upload failed", error.status, error.code);
  }
  return response.json();
};

// Builds a query string from defined, non-empty params.
export const toQueryString = (params: Record<string, string | undefined>): string => {
  const filtered = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ""),
  ) as Record<string, string>;
  return new URLSearchParams(filtered).toString();
};
