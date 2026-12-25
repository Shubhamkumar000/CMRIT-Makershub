import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, registerMember, uniqueEmail } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";
import type * as Mailer from "../../lib/mailer.js";

let ctx: TestContext;
let mailer: typeof Mailer;

beforeAll(async () => {
  ctx = await setupTestApp();
  mailer = await import("../../lib/mailer.js");
});
afterAll(async () => {
  await ctx.close();
});

const lastEmailTo = (to: string) => [...mailer.getOutbox()].reverse().find((email) => email.to === to)!;

describe("GET/PUT /api/users/me", () => {
  it("returns and updates the profile, clearing details of the previous type", async () => {
    const { agent, email } = await registerMember(ctx, "student");
    expect((await agent.get("/api/users/me")).body.user).toMatchObject({ accountType: "student", usn: "1CR22CS001" });

    const res = await agent.put("/api/users/me").send({
      accountType: "faculty",
      name: "Dr. Asha Rao",
      email,
      phone: "9876500000",
      department: "AIML",
      hodName: "Dr. Kumar",
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      accountType: "faculty",
      name: "Dr. Asha Rao",
      department: "AIML",
      isCmritStudent: false,
    });
    expect(res.body.user.usn).toBeUndefined();
  });

  it("requires a college email to switch to student or faculty", async () => {
    const { agent, email } = await registerMember(ctx, "visitor");
    const res = await agent
      .put("/api/users/me")
      .send({ accountType: "student", name: "Ravi", email, phone: "9876543210", usn: "1CR22CS002" });
    expect(res.status).toBe(400);
  });

  it("does not change the email address through a profile update", async () => {
    const { agent } = await registerMember(ctx, "visitor");
    const res = await agent.put("/api/users/me").send({
      accountType: "visitor",
      name: "Ravi",
      email: uniqueEmail(),
      phone: "9876543210",
      institution: "RVCE",
      place: "Bengaluru",
      visitPurpose: "Visit",
    });
    expect(res.status).toBe(400);
  });

  it("lets an account from before account types complete its profile", async () => {
    const email = uniqueEmail("legacy", "cmrit.ac.in");
    await ctx.db.collection("users").insertOne({
      name: "Old Student",
      email,
      password: await bcrypt.hash("oldpass", 10),
      role: "student",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const agent = ctx.agent();
    await agent.post("/api/auth/login").send({ email, password: "oldpass" });

    // Member-only actions wait until the profile is complete.
    const blocked = await agent
      .post("/api/tickets")
      .send({ location: "CNC bay", title: "Noise", description: "Grinding noise from spindle" });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("PROFILE_INCOMPLETE");

    const res = await agent
      .put("/api/users/me")
      .send({ accountType: "student", name: "Old Student", email, phone: "9876543210", usn: "1CR20EC010" });
    expect(res.body.user).toMatchObject({ profileComplete: true, accountType: "student" });
    expect(
      (
        await agent
          .post("/api/tickets")
          .send({ location: "CNC bay", title: "Noise", description: "Grinding noise from spindle" })
      ).status,
    ).toBe(201);
  });

  it("is not available to the admin account", async () => {
    const { agent, user } = await loginAdmin(ctx);
    const res = await agent.put("/api/users/me").send({
      accountType: "visitor",
      name: "x",
      email: user.email,
      phone: "9876543210",
      institution: "a",
      place: "b",
      visitPurpose: "c",
    });
    expect(res.status).toBe(403);
  });
});

describe("POST /api/users/me/email", () => {
  it("changes the email straight away (unverified) when verification is not required", async () => {
    const { agent } = await registerMember(ctx, "visitor");
    const newEmail = uniqueEmail("changed");
    const res = await agent.post("/api/users/me/email").send({ email: newEmail });
    expect(res.body).toMatchObject({ pending: false, user: { email: newEmail, emailVerified: false } });
    expect(lastEmailTo(newEmail).subject).toMatch(/Verify your email/);
  });

  it("keeps student and faculty accounts on a college email, and refuses taken addresses", async () => {
    const { agent } = await registerMember(ctx, "student");
    expect((await agent.post("/api/users/me/email").send({ email: uniqueEmail() })).status).toBe(400);
    const other = await registerMember(ctx, "visitor");
    expect((await agent.post("/api/users/me/email").send({ email: other.email })).status).toBe(400);
  });
});

describe("changing the password", () => {
  it("uses an emailed code, enforces the rules and logs out other devices", async () => {
    const { agent, email, password } = await registerMember(ctx, "visitor");
    const other = ctx.agent();
    await other.post("/api/auth/login").send({ email, password });

    expect((await agent.post("/api/users/me/password/code")).status).toBe(200);
    const code = lastEmailTo(email).text.match(/code is: (\d{6})/)![1]!;

    expect((await agent.put("/api/users/me/password").send({ newPassword: "NewPass123" })).status).toBe(400);
    expect((await agent.put("/api/users/me/password").send({ newPassword: "weak", code })).status).toBe(400);

    const res = await agent.put("/api/users/me/password").send({ newPassword: "NewPass123", code });
    expect(res.status).toBe(200);
    expect((await agent.get("/api/users/me")).status).toBe(200);
    expect((await other.get("/api/users/me")).status).toBe(401);
    expect((await ctx.api.post("/api/auth/login").send({ email, password: "NewPass123" })).status).toBe(200);
  });
});
