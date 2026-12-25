// Low-level HTTP client shared by every feature's api.ts.
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

export const getAuthToken = (): string | null =>
  sessionStorage.getItem("authToken") || localStorage.getItem("authToken");

type ErrorBody = { message?: string; errors?: Array<{ msg?: string }> };

// Turns an error response body into the most useful message for the user.
export const getErrorMessage = (body: ErrorBody, status: number): string => {
  const validationMessage = Array.isArray(body.errors) && body.errors.length > 0 ? body.errors[0]?.msg : null;
  return validationMessage || body.message || `HTTP error! status: ${status}`;
};

// JSON request with the stored auth token attached. Throws an Error carrying the server's message on failure.
export const apiRequest = async (endpoint: string, options: RequestInit = {}) => {
  const token = getAuthToken();

  const config: RequestInit = {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(getErrorMessage(errorData, response.status));
    }

    return await response.json();
  } catch (error) {
    console.error("API request error:", error);
    throw error;
  }
};

// Multipart upload of a single file under `fieldName`.
export const uploadRequest = async (endpoint: string, file: File, fieldName: string, fallbackMessage?: string) => {
  const token = getAuthToken();
  const formData = new FormData();
  formData.append(fieldName, file);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || fallbackMessage || `HTTP error! status: ${response.status}`);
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
