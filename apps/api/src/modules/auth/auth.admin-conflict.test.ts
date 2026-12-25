import bcrypt from "bcryptjs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, TEST_ADMIN, type TestContext } from "../../test/harness.js";

// Separate file: the admin email is fixed when the app's configuration loads.
const CONFLICT_EMAIL = "conflict-admin@cmrit.ac.in";
let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp({ ADMIN_EMAIL: CONFLICT_EMAIL });
});
afterAll(async () => {
  await ctx.close();
});

it("never promotes an existing non-admin account that holds the admin email", async () => {
  await ctx.db.collection("users").insertOne({
    name: "Squatter",
    email: CONFLICT_EMAIL,
    password: await bcrypt.hash("x12345", 10),
    role: "student",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const res = await ctx.api.post("/api/auth/admin-login").send({ username: "admin", password: TEST_ADMIN.password });
  expect(res.status).toBe(409);
  expect(res.body.token).toBeUndefined();

  const account = await ctx.db.collection("users").findOne({ email: CONFLICT_EMAIL });
  expect(account!.role).toBe("student");
});
