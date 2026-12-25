import { afterAll, beforeAll, expect, it } from "vitest";
import { loginAdmin, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("has defaults: no discount, closed on Sundays", async () => {
  const res = await ctx.api.get("/api/settings/booking");
  expect(res.status).toBe(200);
  expect(res.body.settings).toEqual({ cmritDiscountPercent: 0, closedWeekdays: [0], closedDates: [] });
});

it("lets the admin set the CMRIT discount and closed days", async () => {
  const admin = await loginAdmin(ctx);
  const res = await admin.agent
    .put("/api/settings/booking")
    .send({ cmritDiscountPercent: 35, closedWeekdays: [0, 6], closedDates: ["2027-01-26", "2027-01-01"] });
  expect(res.status).toBe(200);
  expect(res.body.settings).toEqual({
    cmritDiscountPercent: 35,
    closedWeekdays: [0, 6],
    closedDates: ["2027-01-01", "2027-01-26"],
  });
  expect((await ctx.api.get("/api/settings/booking")).body.settings.cmritDiscountPercent).toBe(35);

  for (const bad of [{ cmritDiscountPercent: 101 }, { cmritDiscountPercent: 10.5 }, { closedDates: ["2027-02-30"] }]) {
    const rejected = await admin.agent
      .put("/api/settings/booking")
      .send({ cmritDiscountPercent: 10, closedWeekdays: [], closedDates: [], ...bad });
    expect(rejected.status).toBe(400);
  }
});

it("is admin only to change", async () => {
  const student = await registerStudent(ctx);
  const body = { cmritDiscountPercent: 90, closedWeekdays: [], closedDates: [] };
  expect((await student.agent.put("/api/settings/booking").send(body)).status).toBe(403);
  expect((await ctx.api.put("/api/settings/booking").send(body)).status).toBe(401);
});
