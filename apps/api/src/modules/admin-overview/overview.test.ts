import { afterAll, beforeAll, expect, it } from "vitest";
import { loginAdmin, registerMember, submitIdea, validMsmeApplication } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("shows the admin what needs attention across modules", async () => {
  const admin = await loginAdmin(ctx);
  const member = await registerMember(ctx);
  await submitIdea(member.agent);
  await ctx.api.post("/api/msme/applications").send(validMsmeApplication());
  const res = await admin.agent.get("/api/admin/overview");
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ applications: { new: 1, open: 1 }, msme: { new: 1 }, tickets: { open: 0 } });
  expect((await member.agent.get("/api/admin/overview")).status).toBe(403);
});
