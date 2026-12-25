import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let adminToken: string;
let adminId: string;
let student: Awaited<ReturnType<typeof registerStudent>>;

const validTicket = { equipment: "Laser Cutter", title: "Laser not firing", description: "Tube does not ignite" };

beforeAll(async () => {
  ctx = await setupTestApp();
  const admin = await loginAdmin(ctx);
  adminToken = admin.token;
  adminId = admin.user.id;
  student = await registerStudent(ctx, { name: "Asha Rao" });
});
afterAll(async () => {
  await ctx.close();
});

const createTicket = (token = student.token, body: Record<string, unknown> = validTicket) =>
  ctx.api.post("/api/tickets").set(bearer(token)).send(body);

describe("POST /api/tickets", () => {
  it("creates a ticket from the user's identity and notifies admins", async () => {
    const res = await createTicket();
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Ticket created successfully");
    expect(res.body.ticket).toMatchObject({
      ...validTicket,
      userName: "Asha Rao",
      userEmail: student.user.email,
      status: "open",
      priority: "medium",
      assignedTo: "",
    });

    const notifications = await ctx.db
      .collection("notifications")
      .find({ ticketId: { $exists: true } })
      .toArray();
    const adminNotice = notifications.find((n) => String(n.userId) === adminId);
    expect(adminNotice).toMatchObject({
      type: "ticket_created",
      message: `New ticket: "Laser not firing" from Asha Rao`,
    });
  });

  it("validates input and requires a student or MSME user", async () => {
    const missing = await createTicket(student.token, { title: "x", description: "y" });
    expect(missing.status).toBe(400);
    expect(missing.body.errors[0].msg).toBe("Equipment is required");
    const badPriority = await createTicket(student.token, { ...validTicket, priority: "urgent" });
    expect(badPriority.status).toBe(400);
    expect(badPriority.body.errors[0].msg).toBe("Invalid priority");
    expect((await createTicket(adminToken)).status).toBe(403);
  });
});

describe("reading tickets", () => {
  it("shows users only their own tickets", async () => {
    const other = await registerStudent(ctx);
    await createTicket(other.token, { ...validTicket, title: "Other's ticket" });
    const res = await ctx.api.get("/api/tickets/my-tickets").set(bearer(other.token));
    expect(res.status).toBe(200);
    expect(res.body.tickets.map((t: { title: string }) => t.title)).toEqual(["Other's ticket"]);
  });

  it("lists all tickets for admins with the user populated", async () => {
    expect((await ctx.api.get("/api/tickets").set(bearer(student.token))).status).toBe(403);
    const res = await ctx.api.get("/api/tickets").set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.tickets[0].userId).toMatchObject({ name: expect.any(String), email: expect.any(String) });
  });
});

describe("PATCH /api/tickets/:id/status", () => {
  it("resolves a ticket, assigns it and notifies the user", async () => {
    const id = (await createTicket()).body.ticket._id;
    const res = await ctx.api
      .patch(`/api/tickets/${id}/status`)
      .set(bearer(adminToken))
      .send({ status: "resolved", assignedTo: "  Lab Assistant  " });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Ticket updated successfully");
    expect(res.body.ticket).toMatchObject({ status: "resolved", assignedTo: "Lab Assistant" });

    const notice = await ctx.db
      .collection("notifications")
      .findOne({ userId: { $exists: true }, type: "ticket_resolved" });
    expect(notice!.message).toBe(`Your ticket "Laser not firing" has been resolved!`);
  });

  it("KNOWN BUG (Phase 3.2): moving to in-progress updates the ticket but responds with an error", async () => {
    const id = (await createTicket()).body.ticket._id;
    const res = await ctx.api
      .patch(`/api/tickets/${id}/status`)
      .set(bearer(adminToken))
      .send({ status: "in-progress" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const stored = await ctx.db.collection("tickets").findOne({ title: "Laser not firing", status: "in-progress" });
    expect(stored).not.toBeNull();
  });

  it("validates the status and requires an admin", async () => {
    const id = (await createTicket()).body.ticket._id;
    const invalid = await ctx.api.patch(`/api/tickets/${id}/status`).set(bearer(adminToken)).send({ status: "closed" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe("Invalid status");
    expect(
      (await ctx.api.patch(`/api/tickets/${id}/status`).set(bearer(student.token)).send({ status: "resolved" })).status,
    ).toBe(403);
    expect(
      (await ctx.api.patch(`/api/tickets/${newObjectId()}/status`).set(bearer(adminToken)).send({ status: "open" }))
        .status,
    ).toBe(404);
  });
});

describe("DELETE /api/tickets/:id", () => {
  it("deletes the ticket and its notifications", async () => {
    const id = (await createTicket()).body.ticket._id;
    expect((await ctx.api.delete(`/api/tickets/${id}`).set(bearer(student.token))).status).toBe(403);
    const res = await ctx.api.delete(`/api/tickets/${id}`).set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Ticket deleted successfully");
    const { ObjectId } = await import("mongodb");
    expect(await ctx.db.collection("notifications").countDocuments({ ticketId: new ObjectId(id) })).toBe(0);
    expect((await ctx.api.delete(`/api/tickets/${id}`).set(bearer(adminToken))).status).toBe(404);
  });
});
