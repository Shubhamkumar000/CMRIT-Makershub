import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, getErrorMessage, toQueryString } from "./http";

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
    localStorage.clear();
  });

  it("sends JSON with the stored bearer token", async () => {
    localStorage.setItem("authToken", "abc");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/events", { method: "POST", body: "{}" })).resolves.toEqual({ ok: true });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json", Authorization: "Bearer abc" });
  });

  it("throws the server's error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Admin access required" }), { status: 403 })),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(apiRequest("/bookings")).rejects.toThrow("Admin access required");
  });
});
