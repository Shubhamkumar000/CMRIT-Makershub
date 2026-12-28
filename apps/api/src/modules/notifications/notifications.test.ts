import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, newObjectId, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let student: Awaited<ReturnType<typeof registerStudent>>;

beforeAll(async () => {
  ctx = await setupTestApp();
  student = await registerStudent(ctx);
});
afterAll(async () => {
  await ctx.close();
});

const seed = (count: number, userId: string) =>
  ctx.db.collection("notifications").insertMany(
    Array.from({ length: count }, (_, i) => ({
      userId: new ObjectId(userId),
      type: "system",
      title: `Notice ${i + 1}`,
      body: "",
      link: null,
      read: false,
      expiresAt: new Date(Date.now() + 86_400_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
  );

describe("the bell", () => {
  it("pages newest first with an unread count", async () => {
    await seed(25, student.user.id);
    const first = await student.agent.get("/api/notifications");
    expect(first.status).toBe(200);
    expect(first.body.notifications).toHaveLength(20);
    expect(first.body.notifications[0].title).toBe("Notice 25");
    expect(first.body.unreadCount).toBe(25);
    expect(first.body.nextCursor).toBeTruthy();

    const second = await student.agent.get(`/api/notifications?before=${first.body.nextCursor}`);
    expect(second.body.notifications.map((n: { title: string }) => n.title)).toEqual([
      "Notice 5",
      "Notice 4",
      "Notice 3",
      "Notice 2",
      "Notice 1",
    ]);
    expect(second.body.nextCursor).toBeNull();
  });

  it("marks one read and unread, and all read", async () => {
    const list = await student.agent.get("/api/notifications");
    const id = list.body.notifications[0].id;

    expect((await student.agent.post(`/api/notifications/${id}/read`)).body.notification.read).toBe(true);
    expect((await student.agent.get("/api/notifications/unread-count")).body.unreadCount).toBe(24);
    expect((await student.agent.post(`/api/notifications/${id}/unread`)).body.notification.read).toBe(false);
    expect((await student.agent.get("/api/notifications/unread-count")).body.unreadCount).toBe(25);

    const all = await student.agent.post("/api/notifications/read-all");
    expect(all.body.unreadCount).toBe(0);
    expect((await student.agent.get("/api/notifications/unread-count")).body.unreadCount).toBe(0);
  });

  it("keeps each account's notifications to itself", async () => {
    const admin = await loginAdmin(ctx);
    const id = (await student.agent.get("/api/notifications")).body.notifications[0].id;
    expect((await admin.agent.post(`/api/notifications/${id}/read`)).status).toBe(404);
    expect((await admin.agent.delete(`/api/notifications/${id}`)).status).toBe(404);
    expect((await student.agent.delete(`/api/notifications/${id}`)).status).toBe(200);
    expect((await student.agent.delete(`/api/notifications/${newObjectId()}`)).status).toBe(404);
    expect((await student.agent.post("/api/notifications/not-an-id/read")).status).toBe(404);
    expect((await ctx.api.get("/api/notifications")).status).toBe(401);
  });

  it("expire after 90 days", async () => {
    await student.agent
      .post("/api/tickets")
      .send({ location: "Lab", title: "Fan noise", description: "Ceiling fan rattles loudly" });
    const doc = await ctx.db.collection("notifications").findOne({ type: "ticket_created" });
    const days = (doc!.expiresAt.getTime() - doc!.createdAt.getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(90);
    const indexes = await ctx.db.collection("notifications").indexes();
    expect(indexes.find((i) => i.key.expiresAt)).toMatchObject({ expireAfterSeconds: 0 });
  });
});
