import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, registerMember, registrationFor, TEST_PASSWORD, uniqueEmail } from "../../test/fixtures.js";
import { setupTestApp, TEST_ADMIN, type TestContext } from "../../test/harness.js";
import type * as Mailer from "../../lib/mailer.js";

let ctx: TestContext;
let mailer: typeof Mailer;
const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

beforeAll(async () => {
  ctx = await setupTestApp();
  mailer = await import("../../lib/mailer.js");
});
afterAll(async () => {
  await ctx.close();
});

const lastEmailTo = (to: string) => [...mailer.getOutbox()].reverse().find((email) => email.to === to);
const linkToken = (text: string) => new URL(text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;

describe("GET /api/auth/settings", () => {
  it("tells the web app whether email verification is required", async () => {
    const res = await ctx.api.get("/api/auth/settings");
    expect(res.body).toEqual({ emailVerificationRequired: false, emailEnabled: true });
  });
});

describe("POST /api/auth/register", () => {
  it.each(["student", "faculty", "visitor"] as const)("registers a %s with their details", async (type) => {
    const body = registrationFor(type);
    const res = await ctx.api.post("/api/auth/register").send(body);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ emailVerificationRequired: false, verificationEmailSent: true });

    const stored = await ctx.db.collection("users").findOne({ email: body.email });
    expect(stored).toMatchObject({ accountType: type, emailVerified: false, status: "active", roles: [] });
    expect(stored!.password).not.toBe(TEST_PASSWORD);
    expect(stored!.profileCompletedAt).toBeInstanceOf(Date);
    if (type === "student") expect(stored).toMatchObject({ usn: "1CR22CS001", isCmritStudent: true });
    if (type === "faculty")
      expect(stored).toMatchObject({ department: "CSE", hodName: "Dr. Mehta", isCmritStudent: false });
    if (type === "visitor")
      expect(stored).toMatchObject({ institution: "RVCE", place: "Bengaluru", visitPurpose: "Hackathon" });
  });

  it("sends a verification link to the new address", async () => {
    const body = registrationFor("student");
    await ctx.api.post("/api/auth/register").send(body);
    const email = lastEmailTo(body.email);
    expect(email?.subject).toMatch(/Verify your email/);
    expect(email?.text).toContain("http://localhost:8080/verify-email?token=");
  });

  it("requires a college email for students and faculty", async () => {
    const res = await ctx.api.post("/api/auth/register").send(registrationFor("faculty", { email: uniqueEmail() }));
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toEqual({ path: "email", msg: "Use your @cmrit.ac.in email address" });
  });

  it("enforces the password rules", async () => {
    const res = await ctx.api.post("/api/auth/register").send(registrationFor("visitor", { password: "password1" }));
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toMatch(/uppercase letter/);
  });

  it("rejects duplicate (case-insensitive) and reserved emails", async () => {
    const body = registrationFor("visitor");
    await ctx.api.post("/api/auth/register").send(body);
    const dup = await ctx.api.post("/api/auth/register").send({ ...body, email: body.email.toUpperCase() });
    expect(dup.status).toBe(400);
    expect(dup.body.message).toBe("An account with this email already exists");

    const reserved = await ctx.api
      .post("/api/auth/register")
      .send(registrationFor("visitor", { email: TEST_ADMIN.email }));
    expect(reserved.status).toBe(400);
  });

  it("ignores attempts to self-assign roles, verification or admin", async () => {
    const body = registrationFor("visitor", { roles: ["msme"], status: "active", emailVerified: true });
    await ctx.api.post("/api/auth/register").send(body);
    const stored = await ctx.db.collection("users").findOne({ email: body.email });
    expect(stored).toMatchObject({ roles: [], emailVerified: false });
    const asAdmin = await ctx.api
      .post("/api/auth/register")
      .send({ ...registrationFor("visitor"), accountType: "admin" });
    expect(asAdmin.status).toBe(400);
  });
});

describe("email verification", () => {
  it("verifies the address once, from the emailed link", async () => {
    const body = registrationFor("student");
    await ctx.api.post("/api/auth/register").send(body);
    const token = linkToken(lastEmailTo(body.email)!.text);

    const res = await ctx.api.post("/api/auth/verify-email").send({ token });
    expect(res.status).toBe(200);
    const stored = await ctx.db.collection("users").findOne({ email: body.email });
    expect(stored).toMatchObject({ emailVerified: true, emailVerificationTokenHash: null });

    expect((await ctx.api.post("/api/auth/verify-email").send({ token })).status).toBe(400);
  });

  it("resends a link without revealing whether the account exists", async () => {
    const body = registrationFor("visitor");
    await ctx.api.post("/api/auth/register").send(body);
    const before = mailer.getOutbox().length;
    // Straight after registering, the link just sent still works, so no second email (at most one a minute).
    await ctx.api.post("/api/auth/resend-verification").send({ email: body.email });
    expect(mailer.getOutbox().length).toBe(before);

    // A couple of minutes later a new link is sent.
    await ctx.db
      .collection("users")
      .updateOne(
        { email: body.email },
        { $set: { emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000 - 2 * 60 * 1000) } },
      );
    const known = await ctx.api.post("/api/auth/resend-verification").send({ email: body.email });
    const unknown = await ctx.api.post("/api/auth/resend-verification").send({ email: uniqueEmail() });
    expect(known.body).toEqual(unknown.body);
    expect(mailer.getOutbox().length).toBe(before + 1);
  });
});

describe("login and sessions", () => {
  it("logs in with email and password and sets an httpOnly session cookie", async () => {
    const body = registrationFor("visitor");
    await ctx.api.post("/api/auth/register").send(body);
    const agent = ctx.agent();
    const res = await agent.post("/api/auth/login").send({ email: body.email.toUpperCase(), password: body.password });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: body.email, accountType: "visitor", profileComplete: true });
    expect(res.body.user.password).toBeUndefined();
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/^mh_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api/);

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(body.email);
  });

  it("stores only a hash of the session token", async () => {
    const { user } = await registerMember(ctx, "visitor");
    const session = await ctx.db.collection("sessions").findOne({ userId: new ObjectId(user.id) });
    expect(session!.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects wrong passwords and unknown emails with the same message", async () => {
    const { email } = await registerMember(ctx, "visitor");
    const wrong = await ctx.api.post("/api/auth/login").send({ email, password: "Nope12345" });
    const unknown = await ctx.api.post("/api/auth/login").send({ email: uniqueEmail(), password: "Nope12345" });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("requires a valid session for /me", async () => {
    expect((await ctx.api.get("/api/auth/me")).status).toBe(401);
    const forged = await ctx.api.get("/api/auth/me").set("Cookie", "mh_session=forged-token");
    expect(forged.status).toBe(401);
  });

  it("logs out the current session only", async () => {
    const { agent, email, password } = await registerMember(ctx, "visitor");
    const second = ctx.agent();
    await second.post("/api/auth/login").send({ email, password });

    expect((await agent.post("/api/auth/logout")).status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await second.get("/api/auth/me")).status).toBe(200);
  });

  it("logs out everywhere", async () => {
    const { agent, email, password } = await registerMember(ctx, "visitor");
    const second = ctx.agent();
    await second.post("/api/auth/login").send({ email, password });

    expect((await agent.post("/api/auth/logout-all")).status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await second.get("/api/auth/me")).status).toBe(401);
  });

  it("upgrades an MSME account created before account types existed", async () => {
    const email = uniqueEmail("legacy");
    await ctx.db.collection("users").insertOne({
      name: "Legacy Owner",
      email,
      password: await bcrypt.hash("oldpass", 10),
      role: "msme",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const res = await ctx.agent().post("/api/auth/login").send({ email, password: "oldpass" });
    expect(res.status).toBe(200);
    // Weak legacy passwords keep working until changed; the profile has to be completed first.
    expect(res.body.user).toMatchObject({ roles: ["msme"], accountType: null, profileComplete: false });
  });
});

describe("admin login", () => {
  // Stands in for the password the original code seeded every admin with.
  const OLD_DEFAULT_PASSWORD = "old-default-password";

  it("handles an admin record still holding the old default password", async () => {
    await ctx.db.collection("users").deleteMany({ email: TEST_ADMIN.email });
    await ctx.db.collection("users").insertOne({
      name: "Administrator",
      email: TEST_ADMIN.email,
      password: await bcrypt.hash(OLD_DEFAULT_PASSWORD, 10),
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const viaStudentLogin = await ctx.api
      .post("/api/auth/login")
      .send({ email: TEST_ADMIN.email, password: OLD_DEFAULT_PASSWORD });
    expect(viaStudentLogin.status).toBe(403);
    expect(viaStudentLogin.headers["set-cookie"]).toBeUndefined();

    const oldDefault = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: "admin", password: OLD_DEFAULT_PASSWORD });
    expect(oldDefault.status).toBe(401);

    const ok = await ctx
      .agent()
      .post("/api/auth/admin-login")
      .send({ username: "ADMIN", password: TEST_ADMIN.password });
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ email: TEST_ADMIN.email, accountType: "admin" });

    const stored = await ctx.db.collection("users").findOne({ email: TEST_ADMIN.email });
    expect(stored!.accountType).toBe("admin");
    expect(await bcrypt.compare(TEST_ADMIN.password, stored!.password)).toBe(true);
    expect(await bcrypt.compare(OLD_DEFAULT_PASSWORD, stored!.password)).toBe(false);
  });

  it("accepts the admin email as the username and rejects anything else", async () => {
    expect((await loginAdmin(ctx)).user.accountType).toBe("admin");
    const byEmail = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: TEST_ADMIN.email, password: TEST_ADMIN.password });
    expect(byEmail.status).toBe(200);
    const wrong = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: "nobody", password: TEST_ADMIN.password });
    expect(wrong.status).toBe(401);
    const injection = await ctx.api.post("/api/auth/admin-login").send({ username: { $ne: 1 }, password: "x" });
    expect(injection.status).toBe(400);
  });
});

describe("forgot password", () => {
  it("gives the same answer for known and unknown emails and emails a code", async () => {
    const { email } = await registerMember(ctx, "visitor");
    const known = await ctx.api.post("/api/auth/forgot-password").send({ email });
    const unknown = await ctx.api.post("/api/auth/forgot-password").send({ email: uniqueEmail() });
    expect(known.body).toEqual(unknown.body);
    expect(lastEmailTo(email)!.text).toMatch(/verification code is: \d{6}/);
    const stored = await ctx.db.collection("users").findOne({ email });
    expect(stored!.resetPasswordToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it("never issues a code for the admin", async () => {
    await loginAdmin(ctx);
    await ctx.api.post("/api/auth/forgot-password").send({ email: TEST_ADMIN.email });
    const admin = await ctx.db.collection("users").findOne({ email: TEST_ADMIN.email });
    expect(admin!.resetPasswordToken ?? null).toBeNull();
  });

  const armCode = (email: string, code: string) =>
    ctx.db.collection("users").updateOne(
      { email },
      {
        $set: {
          resetPasswordToken: sha256(code),
          resetPasswordAttempts: 0,
          resetPasswordExpires: new Date(Date.now() + 60_000),
        },
      },
    );

  it("locks the code after 5 wrong attempts, including parallel guesses", async () => {
    const { email } = await registerMember(ctx, "visitor");
    await armCode(email, "123456");
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        ctx.api.post("/api/auth/reset-password").send({ email, token: String(200000 + i), newPassword: "NewPass123" }),
      ),
    );
    expect(responses.every((r) => r.status === 400)).toBe(true);
    const correct = await ctx.api
      .post("/api/auth/reset-password")
      .send({ email, token: "123456", newPassword: "NewPass123" });
    expect(correct.status).toBe(400);
  });

  it("resets with the emailed code, enforces the rules, and ends existing sessions", async () => {
    const { agent, email } = await registerMember(ctx, "visitor");
    await ctx.api.post("/api/auth/forgot-password").send({ email });
    const code = lastEmailTo(email)!.text.match(/code is: (\d{6})/)![1]!;

    const weak = await ctx.api.post("/api/auth/reset-password").send({ email, token: code, newPassword: "weakpass" });
    expect(weak.status).toBe(400);

    const ok = await ctx.api.post("/api/auth/reset-password").send({ email, token: code, newPassword: "NewPass123" });
    expect(ok.status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await ctx.api.post("/api/auth/login").send({ email, password: "NewPass123" })).status).toBe(200);
    const reuse = await ctx.api.post("/api/auth/reset-password").send({ email, token: code, newPassword: "Again1234" });
    expect(reuse.status).toBe(400);
  });
});
