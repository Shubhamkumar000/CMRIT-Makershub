import { afterAll, beforeAll, expect, it } from "vitest";
import { loginAdmin } from "../test/fixtures.js";
import { setupTestApp, type TestContext } from "../test/harness.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("returns validation errors with a message, a code and per-field details", async () => {
  const res = await ctx.api.post("/api/auth/login").send({ email: "nope" });
  expect(res.status).toBe(400);
  expect(res.body).toMatchObject({ message: "Valid email is required", code: "VALIDATION_ERROR" });
  expect(res.body.errors).toEqual([
    { path: "email", msg: "Valid email is required" },
    { path: "password", msg: "Password is required" },
  ]);
});

it("turns malformed JSON into a 400", async () => {
  const res = await ctx.api.post("/api/auth/login").set("Content-Type", "application/json").send("{not json");
  expect(res.status).toBe(400);
  expect(res.body).toMatchObject({ message: "Malformed JSON body", code: "MALFORMED_JSON" });
});

it("turns malformed ids into a 400 instead of a 500", async () => {
  const { agent: admin } = await loginAdmin(ctx);
  const res = await admin.get("/api/startups/admin/not-an-id");
  expect(res.status).toBe(400);
  expect(res.body.code).toBe("INVALID_ID");
});

it("ignores unknown fields instead of storing them", async () => {
  const { agent: admin } = await loginAdmin(ctx);
  const res = await admin
    .post("/api/events")
    .send({ title: "T", description: "D", date: "Jan 1 2027", time: "10:00", venue: "Lab", isAdmin: true });
  expect(res.status).toBe(201);
  const stored = await ctx.db.collection("events").findOne({ title: "T" });
  expect(stored).not.toHaveProperty("isAdmin");
});
