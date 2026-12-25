import { afterAll, beforeAll, expect, it } from "vitest";
import { loginAdmin, newObjectId, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("lists, counts, marks read and deletes a user's own notifications", async () => {
  const admin = await loginAdmin(ctx);
  const student = await registerStudent(ctx);
  await student.agent
    .post("/api/tickets")
    .send({ equipment: "CNC Machine", title: "Spindle noise", description: "Grinding sound" });

  const list = await admin.agent.get("/api/notifications");
  expect(list.status).toBe(200);
  expect(list.body.notifications).toHaveLength(1);
  expect(list.body.notifications[0]).toMatchObject({ read: false, type: "ticket_created" });

  expect((await admin.agent.get("/api/notifications/unread-count")).body).toEqual({
    unreadCount: 1,
  });

  const marked = await admin.agent.patch("/api/notifications/mark-read");
  expect(marked.body.message).toBe("Notifications marked as read");
  expect((await admin.agent.get("/api/notifications/unread-count")).body).toEqual({
    unreadCount: 0,
  });

  const id = list.body.notifications[0]._id;
  const notMine = await student.agent.delete(`/api/notifications/${id}`);
  expect(notMine.status).toBe(404);
  expect(notMine.body.message).toBe("Notification not found");

  const deleted = await admin.agent.delete(`/api/notifications/${id}`);
  expect(deleted.status).toBe(200);
  expect(deleted.body.message).toBe("Notification deleted successfully");
  expect((await admin.agent.delete(`/api/notifications/${newObjectId()}`)).status).toBe(404);

  expect((await ctx.api.get("/api/notifications")).status).toBe(401);
});
