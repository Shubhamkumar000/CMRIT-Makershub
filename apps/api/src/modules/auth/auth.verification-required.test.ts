import { afterAll, beforeAll, expect, it } from "vitest";
import { registrationFor } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";
import type * as Mailer from "../../lib/mailer.js";

// Separate file: REQUIRE_EMAIL_VERIFICATION is fixed when the app's configuration loads.
let ctx: TestContext;
let mailer: typeof Mailer;

beforeAll(async () => {
  ctx = await setupTestApp({ REQUIRE_EMAIL_VERIFICATION: "true" });
  mailer = await import("../../lib/mailer.js");
});
afterAll(async () => {
  await ctx.close();
});

const tokenFromLastEmailTo = (to: string) => {
  const email = [...mailer.getOutbox()].reverse().find((e) => e.to === to)!;
  return new URL(email.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
};

it("blocks login until the emailed link is clicked", async () => {
  const body = registrationFor("student");
  const registered = await ctx.api.post("/api/auth/register").send(body);
  expect(registered.body.emailVerificationRequired).toBe(true);
  expect((await ctx.api.get("/api/auth/settings")).body.emailVerificationRequired).toBe(true);

  const blocked = await ctx.api.post("/api/auth/login").send({ email: body.email, password: body.password });
  expect(blocked.status).toBe(403);
  expect(blocked.body.code).toBe("EMAIL_NOT_VERIFIED");

  await ctx.api.post("/api/auth/verify-email").send({ token: tokenFromLastEmailTo(body.email) });
  expect((await ctx.api.post("/api/auth/login").send({ email: body.email, password: body.password })).status).toBe(200);
});

it("keeps the old email until a changed address is confirmed", async () => {
  const body = registrationFor("visitor");
  await ctx.api.post("/api/auth/register").send(body);
  await ctx.api.post("/api/auth/verify-email").send({ token: tokenFromLastEmailTo(body.email) });
  const agent = ctx.agent();
  await agent.post("/api/auth/login").send({ email: body.email, password: body.password });

  const newEmail = `new.${body.email}`;
  const res = await agent.post("/api/users/me/email").send({ email: newEmail });
  expect(res.body).toMatchObject({ pending: true, user: { email: body.email, pendingEmail: newEmail } });

  await ctx.api.post("/api/auth/verify-email").send({ token: tokenFromLastEmailTo(newEmail) });
  const me = await agent.get("/api/users/me");
  expect(me.body.user).toMatchObject({ email: newEmail, pendingEmail: null, emailVerified: true });
});
