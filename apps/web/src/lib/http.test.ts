import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, getErrorMessage, SESSION_EXPIRED_EVENT, toQueryString } from "./http";

describe("getErrorMessage", () => {
  it("prefers the first validation error", () => {
    expect(getErrorMessage({ message: "Bad request", errors: [{ msg: "Valid email is required" }] }, 400)).toBe(
      "Valid email is required",
    );
  });

  it("falls back to the server message, then the status", () => {
    expect(getErrorMessage({ message: "Invalid credentials" }, 401)).toBe("Invalid credentials");
    expect(getErrorMessage({}, 503)).toBe("HTTP error! status: 503");
  });
});

describe("toQueryString", () => {
  it("drops undefined and empty values", () => {
    expect(toQueryString({ search: "drone", status: "", type: undefined, category: "Templates" })).toBe(
      "search=drone&category=Templates",
    );
  });
});

describe("apiRequest", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls the same-origin API with the session cookie and JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/events", { method: "POST", body: "{}" })).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/events");
    expect(init).toMatchObject({ method: "POST", credentials: "include" });
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("throws an ApiError with the server's message, code and field errors", async () => {
    const body = {
      message: "Use your @cmrit.ac.in email address",
      code: "VALIDATION_ERROR",
      errors: [{ path: "email", msg: "Use your @cmrit.ac.in email address" }],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));

    const error = await apiRequest("/auth/register").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: body.message,
      status: 400,
      code: "VALIDATION_ERROR",
      fieldErrors: body.errors,
    });
  });

  it("announces an expired session on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Please log in" }), { status: 401 })),
    );
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);

    await expect(apiRequest("/users/me")).rejects.toThrow("Please log in");
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });
});
