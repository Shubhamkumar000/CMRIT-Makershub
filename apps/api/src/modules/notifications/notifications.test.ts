import { afterAll, beforeAll, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent } from "../../test/fixtures.js";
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
  await ctx.api
    .post("/api/tickets")
    .set(bearer(student.token))
    .send({ equipment: "CNC Machine", title: "Spindle noise", description: "Grinding sound" });

  const list = await ctx.api.get("/api/notifications").set(bearer(admin.token));
  expect(list.status).toBe(200);
  expect(list.body.notifications).toHaveLength(1);
  expect(list.body.notifications[0]).toMatchObject({ read: false, type: "ticket_created" });

  expect((await ctx.api.get("/api/notifications/unread-count").set(bearer(admin.token))).body).toEqual({
    unreadCount: 1,
  });

  const marked = await ctx.api.patch("/api/notifications/mark-read").set(bearer(admin.token));
  expect(marked.body.message).toBe("Notifications marked as read");
  expect((await ctx.api.get("/api/notifications/unread-count").set(bearer(admin.token))).body).toEqual({
    unreadCount: 0,
  });

  const id = list.body.notifications[0]._id;
  const notMine = await ctx.api.delete(`/api/notifications/${id}`).set(bearer(student.token));
  expect(notMine.status).toBe(404);
  expect(notMine.body.message).toBe("Notification not found");

  const deleted = await ctx.api.delete(`/api/notifications/${id}`).set(bearer(admin.token));
  expect(deleted.status).toBe(200);
  expect(deleted.body.message).toBe("Notification deleted successfully");
  expect((await ctx.api.delete(`/api/notifications/${newObjectId()}`).set(bearer(admin.token))).status).toBe(404);

  expect((await ctx.api.get("/api/notifications")).status).toBe(401);
});
