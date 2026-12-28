import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, newObjectId, registerMember } from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let admin: Agent;

beforeAll(async () => {
  ctx = await setupTestApp();
  admin = (await loginAdmin(ctx)).agent;
});
afterAll(async () => {
  await ctx.close();
});

describe("listing users", () => {
  it("is for admins only", async () => {
    const { agent } = await registerMember(ctx, "student");
    expect((await agent.get("/api/admin/users")).status).toBe(403);
    expect((await ctx.api.get("/api/admin/users")).status).toBe(401);
  });

  it("shows newest first, 50 at a time, with a cursor for the next page", async () => {
    const docs = Array.from({ length: 60 }, (_, i) => ({
      name: `Bulk User ${i}`,
      email: `bulk${i}@example.com`,
      password: "x",
      accountType: "visitor",
      roles: [],
      status: "active",
      emailVerified: false,
      searchText: `bulk user ${i} bulk${i}@example.com`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
      updatedAt: new Date(),
    }));
    await ctx.db.collection("users").insertMany(docs);

    const first = await admin.get("/api/admin/users").query({ search: "bulk" });
    expect(first.status).toBe(200);
    expect(first.body.users).toHaveLength(50);
    expect(first.body.total).toBe(60);
    expect(first.body.users[0].name).toBe("Bulk User 59");
    expect(first.body.users[0].password).toBeUndefined();

    const second = await admin.get("/api/admin/users").query({ search: "bulk", cursor: first.body.nextCursor });
    expect(second.body.users.map((u: { name: string }) => u.name)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Bulk User ${9 - i}`),
    );
    expect(second.body.nextCursor).toBeNull();
    expect((await admin.get("/api/admin/users").query({ cursor: "garbage" })).status).toBe(400);
  });

  it("searches forgivingly: any case, any part of a word, any profile detail, every word", async () => {
    await registerMember(ctx, "faculty", { name: "Harpreet Singh", hodName: "Dr. Iyer" });
    await registerMember(ctx, "student", { name: "Ananya Singhania", usn: "1CR23AI099" });

    const names = async (search: string) =>
      (await admin.get("/api/admin/users").query({ search })).body.users.map((u: { name: string }) => u.name).sort();

    expect(await names("singh")).toEqual(["Ananya Singhania", "Harpreet Singh"]);
    expect(await names("SINGH")).toEqual(["Ananya Singhania", "Harpreet Singh"]);
    expect(await names("har sin")).toEqual(["Harpreet Singh"]);
    expect(await names("1cr23ai")).toEqual(["Ananya Singhania"]);
    expect(await names("iyer")).toEqual(["Harpreet Singh"]);
    expect(await names("(a+)+$")).toEqual([]);
  });

  it("filters by type, verification, status and role", async () => {
    const visitor = await registerMember(ctx, "visitor", { name: "Filter Visitor" });
    const types = (await admin.get("/api/admin/users").query({ accountType: "visitor", search: "filter" })).body.users;
    expect(types.map((u: { id: string }) => u.id)).toEqual([visitor.user.id]);

    const unverified = await admin.get("/api/admin/users").query({ verified: "false", search: "filter visitor" });
    expect(unverified.body.total).toBe(1);
    const verified = await admin.get("/api/admin/users").query({ verified: "true", search: "filter visitor" });
    expect(verified.body.total).toBe(0);

    expect((await admin.get("/api/admin/users").query({ role: "msme" })).body.total).toBe(0);
    expect((await admin.get("/api/admin/users").query({ accountType: "alien" })).status).toBe(400);
  });
});

describe("one user", () => {
  it("shows details with activity counts", async () => {
    const { agent, user } = await registerMember(ctx, "student");
    await agent
      .post("/api/tickets")
      .send({ location: "CNC bay", title: "Noise", description: "Grinding noise from spindle" });
    const res = await admin.get(`/api/admin/users/${user.id}`);
    expect(res.status).toBe(200);
    expect(res.body.activity).toMatchObject({ tickets: 1, bookings: 0, applications: 0, msme: null });
    expect((await admin.get(`/api/admin/users/${newObjectId()}`)).status).toBe(404);
  });

  it("blocks immediately (ending sessions) and unblocks", async () => {
    const { agent, user, email, password } = await registerMember(ctx, "visitor");
    const blocked = await admin.patch(`/api/admin/users/${user.id}/status`).send({ status: "blocked", reason: "Spam" });
    expect(blocked.status).toBe(200);
    expect(blocked.body.user).toMatchObject({ status: "blocked", statusReason: "Spam" });

    expect((await agent.get("/api/users/me")).status).toBe(401);
    const login = await ctx.api.post("/api/auth/login").send({ email, password });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe("ACCOUNT_BLOCKED");

    await admin.patch(`/api/admin/users/${user.id}/status`).send({ status: "active" });
    expect((await ctx.api.post("/api/auth/login").send({ email, password })).status).toBe(200);
  });

  it("cannot block the admin account", async () => {
    const adminUser = await ctx.db.collection("users").findOne({ accountType: "admin" });
    const res = await admin.patch(`/api/admin/users/${String(adminUser!._id)}/status`).send({ status: "blocked" });
    expect(res.status).toBe(400);
  });
});
