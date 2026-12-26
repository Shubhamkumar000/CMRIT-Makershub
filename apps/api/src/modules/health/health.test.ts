import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("reports health", async () => {
  const res = await ctx.api.get("/api/health");
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ status: "OK", database: "connected", timestamp: expect.any(String) });
});

it("returns 404 for unknown routes", async () => {
  const res = await ctx.api.get("/api/does-not-exist");
  expect(res.status).toBe(404);
  expect(res.body.message).toBe("Route not found");
});
