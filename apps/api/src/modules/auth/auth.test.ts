import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, registerStudent, uniqueEmail } from "../../test/fixtures.js";
import { setupTestApp, TEST_ADMIN, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

describe("POST /api/auth/register", () => {
  it("creates a student and returns a token", async () => {
    const email = uniqueEmail();
    const res = await ctx.api.post("/api/auth/register").send({ name: "  Asha  ", email, password: "secret12" });
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Student registered successfully");
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: "Asha", email, role: "student", isCmritStudent: false });
    expect(res.body.user.id).toEqual(expect.any(String));
    expect(res.body.user.password).toBeUndefined();
  });

  it("marks CMRIT students when USN and branch are given", async () => {
    const res = await ctx.api
      .post("/api/auth/register")
      .send({ name: "Ravi", email: uniqueEmail(), password: "secret12", usn: " 1CR22CS001 ", branch: "CSE" });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ isCmritStudent: true, usn: "1CR22CS001", branch: "CSE" });
  });

  it.each([
    [{ email: "a@b.com", password: "secret12" }, "Name is required"],
    [{ name: "A", email: "not-an-email", password: "secret12" }, "Valid email is required"],
    [{ name: "A", email: "a@b.com", password: "123" }, "Password must be at least 6 characters"],
    [{ name: "A", email: "a@b.com", password: "secret12", phone: "abc" }, "Valid phone number required"],
  ])("rejects invalid input %#", async (body, message) => {
    const res = await ctx.api.post("/api/auth/register").send(body);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe(message);
  });

  it("treats emails case-insensitively for duplicates", async () => {
    const email = uniqueEmail();
    await ctx.api.post("/api/auth/register").send({ name: "A", email, password: "secret12" });
    const res = await ctx.api
      .post("/api/auth/register")
      .send({ name: "B", email: email.toUpperCase(), password: "secret12" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Email already registered");
  });

  it("reserves the admin email", async () => {
    const res = await ctx.api
      .post("/api/auth/register")
      .send({ name: "Mallory", email: TEST_ADMIN.email.toUpperCase(), password: "secret12" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/login", () => {
  it("logs in with a case-insensitive email", async () => {
    const { user, password } = await registerStudent(ctx, { phone: "9876543210" });
    const res = await ctx.api.post("/api/auth/login").send({ email: user.email.toUpperCase(), password });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Login successful");
    expect(res.body.user).toMatchObject({ id: user.id, email: user.email, role: "student", phone: "9876543210" });
  });

  it("rejects wrong passwords and unknown emails alike", async () => {
    const { user } = await registerStudent(ctx);
    const wrong = await ctx.api.post("/api/auth/login").send({ email: user.email, password: "nope-nope" });
    const unknown = await ctx.api.post("/api/auth/login").send({ email: uniqueEmail(), password: "nope-nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe("Invalid credentials");
    expect(unknown.body.message).toBe("Invalid credentials");
  });

  it("requires a password", async () => {
    const res = await ctx.api.post("/api/auth/login").send({ email: "a@b.com" });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe("Password is required");
  });
});

describe("GET /api/auth/profile", () => {
  it("returns the current user", async () => {
    const { token, user } = await registerStudent(ctx);
    const res = await ctx.api.get("/api/auth/profile").set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user.id, email: user.email, role: "student" });
  });

  it("distinguishes missing, invalid and orphaned tokens", async () => {
    expect((await ctx.api.get("/api/auth/profile")).status).toBe(401);

    const invalid = await ctx.api.get("/api/auth/profile").set(bearer("garbage"));
    expect(invalid.status).toBe(403);
    expect(invalid.body.message).toBe("Invalid or expired token");

    const { token, user } = await registerStudent(ctx);
    await ctx.db.collection("users").deleteOne({ email: user.email });
    const orphaned = await ctx.api.get("/api/auth/profile").set(bearer(token));
    expect(orphaned.status).toBe(401);
    expect(orphaned.body.message).toBe("Invalid token - user not found");
  });
});

describe("POST /api/auth/admin-login", () => {
  it("handles an admin record still holding the old default password", async () => {
    await ctx.db.collection("users").insertOne({
      name: "Administrator",
      email: TEST_ADMIN.email,
      password: await bcrypt.hash("REDACTED_PASSWORD", 10),
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // The admin account cannot use the student login, even with its stored password.
    const viaStudentLogin = await ctx.api
      .post("/api/auth/login")
      .send({ email: TEST_ADMIN.email, password: "REDACTED_PASSWORD" });
    expect(viaStudentLogin.status).toBe(403);
    expect(viaStudentLogin.body.token).toBeUndefined();

    // The old default password is not accepted by the admin login.
    const oldDefault = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: "admin", password: "REDACTED_PASSWORD" });
    expect(oldDefault.status).toBe(401);

    // Logging in with ADMIN_PASSWORD re-syncs the stored hash, so the old password stops working everywhere.
    const ok = await ctx.api.post("/api/auth/admin-login").send({ username: "ADMIN", password: TEST_ADMIN.password });
    expect(ok.status).toBe(200);
    expect(ok.body.message).toBe("Admin login successful");
    expect(ok.body.user).toMatchObject({ email: TEST_ADMIN.email, role: "admin" });

    const stored = await ctx.db.collection("users").findOne({ email: TEST_ADMIN.email });
    expect(await bcrypt.compare(TEST_ADMIN.password, stored!.password)).toBe(true);
    expect(await bcrypt.compare("REDACTED_PASSWORD", stored!.password)).toBe(false);

    const afterSync = await ctx.api
      .post("/api/auth/login")
      .send({ email: TEST_ADMIN.email, password: "REDACTED_PASSWORD" });
    expect(afterSync.status).toBe(401);
  });

  it("accepts the admin email as the username", async () => {
    const res = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: TEST_ADMIN.email, password: TEST_ADMIN.password });
    expect(res.status).toBe(200);
  });

  it("rejects wrong usernames and non-string input", async () => {
    const wrongUser = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: "nobody", password: TEST_ADMIN.password });
    expect(wrongUser.status).toBe(401);
    expect(wrongUser.body.message).toBe("Invalid admin credentials");

    const injection = await ctx.api
      .post("/api/auth/admin-login")
      .send({ username: { $ne: 1 }, password: TEST_ADMIN.password });
    expect(injection.status).toBe(400);
  });
});

describe("password reset", () => {
  it("gives the same answer for known and unknown emails and never returns the code", async () => {
    const { user } = await registerStudent(ctx);
    const unknown = await ctx.api.post("/api/auth/forgot-password").send({ email: uniqueEmail("ghost") });
    const known = await ctx.api.post("/api/auth/forgot-password").send({ email: user.email });
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(known.body).toEqual(unknown.body);

    const stored = await ctx.db.collection("users").findOne({ email: user.email });
    expect(stored!.resetPasswordToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it("never issues a reset code for the admin", async () => {
    await loginAdmin(ctx);
    const res = await ctx.api.post("/api/auth/forgot-password").send({ email: TEST_ADMIN.email });
    expect(res.status).toBe(200);
    const admin = await ctx.db.collection("users").findOne({ email: TEST_ADMIN.email });
    expect(admin!.resetPasswordToken ?? null).toBeNull();
  });

  const armResetCode = (email: string, code: string) =>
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

  it("locks the code after 5 wrong attempts", async () => {
    const { user } = await registerStudent(ctx);
    await armResetCode(user.email, "123456");

    const statuses: number[] = [];
    let last;
    for (let i = 0; i < 5; i++) {
      last = await ctx.api
        .post("/api/auth/reset-password")
        .send({ email: user.email, token: String(100000 + i), newPassword: "newpass1" });
      statuses.push(last.status);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400]);
    expect(last!.body.message).toMatch(/Too many/);

    const correctAfterLock = await ctx.api
      .post("/api/auth/reset-password")
      .send({ email: user.email, token: "123456", newPassword: "newpass1" });
    expect(correctAfterLock.status).toBe(400);
  });

  it("cannot be brute-forced with parallel guesses", async () => {
    const { user } = await registerStudent(ctx);
    await armResetCode(user.email, "123456");
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        ctx.api
          .post("/api/auth/reset-password")
          .send({ email: user.email, token: String(200000 + i), newPassword: "newpass1" }),
      ),
    );
    expect(responses.every((r) => r.status === 400)).toBe(true);
    const stored = await ctx.db.collection("users").findOne({ email: user.email });
    expect(stored!.resetPasswordToken).toBeNull();
  });

  it("resets the password with the correct code, once", async () => {
    const { user } = await registerStudent(ctx);
    await armResetCode(user.email, "654321");

    const ok = await ctx.api
      .post("/api/auth/reset-password")
      .send({ email: user.email, token: "654321", newPassword: "newpass1" });
    expect(ok.status).toBe(200);
    expect((await ctx.api.post("/api/auth/login").send({ email: user.email, password: "newpass1" })).status).toBe(200);

    const reuse = await ctx.api
      .post("/api/auth/reset-password")
      .send({ email: user.email, token: "654321", newPassword: "again123" });
    expect(reuse.status).toBe(400);
  });
});
