import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../../test/harness.js";

// Production-only behaviour: CORS allow-list and rate limiting.
let ctx: TestContext;
const ALLOWED = "https://cmrit-makershub.vercel.app";

beforeAll(async () => {
  ctx = await setupTestApp({
    NODE_ENV: "production",
    CORS_ORIGINS: ALLOWED,
    AUTH_RATE_LIMIT_MAX: "3",
    RATE_LIMIT_MAX: "1000",
  });
});
afterAll(async () => {
  await ctx.close();
});

it("sends CORS headers only to allowed origins, without failing other requests", async () => {
  const allowed = await ctx.api.get("/api/health").set("Origin", ALLOWED);
  expect(allowed.headers["access-control-allow-origin"]).toBe(ALLOWED);

  const unknown = await ctx.api.get("/api/health").set("Origin", "https://evil.example");
  expect(unknown.status).toBe(200);
  expect(unknown.headers["access-control-allow-origin"]).toBeUndefined();
});

it("rate-limits repeated failed logins", async () => {
  const attempt = () => ctx.api.post("/api/auth/login").send({ email: "x@example.com", password: "wrong-password" });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await attempt()).status);
  expect(statuses).toEqual([401, 401, 401, 429]);
});
