import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../../test/harness.js";

// Production-only behaviour: CORS allow-list and rate limiting.
let ctx: TestContext;
const ALLOWED = "https://cmrit-makershub.vercel.app";

beforeAll(async () => {
  ctx = await setupTestApp({
    NODE_ENV: "production",
    CORS_ORIGINS: ALLOWED,
    APP_URL: ALLOWED,
    EMAIL_TRANSPORT: "smtp",
    AUTH_RATE_LIMIT_MAX: "3",
    PUBLIC_FORM_RATE_LIMIT_MAX: "2",
    EMAIL_RATE_LIMIT_MAX: "3",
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

it("refuses data-changing requests from other sites", async () => {
  const ticket = { equipment: "CNC", title: "x", description: "y" };
  const evil = await ctx.api.post("/api/tickets").set("Origin", "https://evil.example").send(ticket);
  expect(evil.status).toBe(403);
  expect(evil.body.message).toBe("Requests from this site are not allowed");
  // From our own site the request gets through the origin check (and then needs a login).
  const ours = await ctx.api.post("/api/tickets").set("Origin", ALLOWED).send(ticket);
  expect(ours.status).toBe(401);
});

it("marks the session cookie Secure", async () => {
  const body = {
    accountType: "visitor",
    name: "Prod User",
    email: "prod.user@example.com",
    phone: "9876543210",
    institution: "RVCE",
    place: "Bengaluru",
    visitPurpose: "Visit",
    password: "Secret123",
  };
  await ctx.api.post("/api/auth/register").send(body);
  const res = await ctx.api.post("/api/auth/login").send({ email: body.email, password: body.password });
  expect(String(res.headers["set-cookie"])).toMatch(/Secure/);
});

it("rate-limits repeated failed logins for one account without locking anyone else out", async () => {
  // Logged-out page loads check the session (401) many times: these never count as failed logins.
  for (let i = 0; i < 10; i++) expect((await ctx.api.get("/api/auth/me")).status).toBe(401);

  const attempt = (email: string) => ctx.api.post("/api/auth/login").send({ email, password: "wrong-password" });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await attempt("x@example.com")).status);
  expect(statuses).toEqual([401, 401, 401, 429]);
  // Someone else on the same network (same IP) can still log in.
  expect((await attempt("someone.else@example.com")).status).toBe(401);
  const ok = await ctx.api.post("/api/auth/login").send({ email: "prod.user@example.com", password: "Secret123" });
  expect(ok.status).toBe(200);
});

it("limits requests that send email, per IP", async () => {
  const ask = () => ctx.api.post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
  // The registration earlier in this file used one of the three.
  expect([(await ask()).status, (await ask()).status, (await ask()).status]).toEqual([200, 200, 429]);
});

it("limits the public 'Connect your business' form per IP", async () => {
  const send = () => ctx.api.post("/api/msme/applications").set("Origin", ALLOWED).send({});
  expect((await send()).status).toBe(400);
  expect((await send()).status).toBe(400);
  const limited = await send();
  expect(limited.status).toBe(429);
  expect(limited.body.code).toBe("RATE_LIMITED");
  // Other public pages are not affected.
  expect((await ctx.api.get("/api/events").set("Origin", ALLOWED)).status).toBe(200);
});
