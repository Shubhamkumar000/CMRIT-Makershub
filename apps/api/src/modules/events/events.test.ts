import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, validEvent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let adminToken: string;
let studentToken: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  adminToken = (await loginAdmin(ctx)).token;
  studentToken = (await registerStudent(ctx)).token;
});
afterAll(async () => {
  await ctx.close();
});

describe("events", () => {
  it("lets an admin create an event with defaults", async () => {
    const res = await ctx.api.post("/api/events").set(bearer(adminToken)).send(validEvent());
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Event created successfully");
    expect(res.body.event).toMatchObject({
      title: "IoT Workshop",
      image: "",
      organizer: "CMRIT MakerSpace",
      status: "upcoming",
      maxAttendees: 100,
      currentAttendees: 0,
    });
  });

  it("forbids non-admins and validates input", async () => {
    const asStudent = await ctx.api.post("/api/events").set(bearer(studentToken)).send(validEvent());
    expect(asStudent.status).toBe(403);
    expect(asStudent.body.message).toBe("Admin access required");
    expect((await ctx.api.post("/api/events").send(validEvent())).status).toBe(401);

    const invalid = await ctx.api
      .post("/api/events")
      .set(bearer(adminToken))
      .send(validEvent({ title: "" }));
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe("Title is required");
  });

  it("lists events publicly, sorted by the date text", async () => {
    await ctx.api
      .post("/api/events")
      .set(bearer(adminToken))
      .send(validEvent({ title: "B", date: "Sep 5 2026" }));
    await ctx.api
      .post("/api/events")
      .set(bearer(adminToken))
      .send(validEvent({ title: "A", date: "Aug 18 2026" }));
    const res = await ctx.api.get("/api/events");
    expect(res.status).toBe(200);
    const dates = res.body.events.map((e: { date: string }) => e.date);
    // KNOWN ISSUE (Phase 3.5): alphabetical, so "Oct" sorts before "Sep".
    expect(dates).toEqual([...dates].sort());
  });

  it("updates and deletes events", async () => {
    const created = await ctx.api.post("/api/events").set(bearer(adminToken)).send(validEvent());
    const id = created.body.event._id;

    const updated = await ctx.api.put(`/api/events/${id}`).set(bearer(adminToken)).send({ venue: "Main Auditorium" });
    expect(updated.status).toBe(200);
    expect(updated.body.message).toBe("Event updated successfully");
    expect(updated.body.event.venue).toBe("Main Auditorium");

    const empty = await ctx.api.put(`/api/events/${id}`).set(bearer(adminToken)).send({ title: "" });
    expect(empty.status).toBe(400);
    expect(empty.body.errors[0].msg).toBe("Title cannot be empty");

    expect(
      (await ctx.api.put(`/api/events/${newObjectId()}`).set(bearer(adminToken)).send({ venue: "X" })).status,
    ).toBe(404);
    expect((await ctx.api.put(`/api/events/${id}`).set(bearer(studentToken)).send({ venue: "X" })).status).toBe(403);

    const deleted = await ctx.api.delete(`/api/events/${id}`).set(bearer(adminToken));
    expect(deleted.status).toBe(200);
    expect(deleted.body.message).toBe("Event deleted successfully");
    const again = await ctx.api.delete(`/api/events/${id}`).set(bearer(adminToken));
    expect(again.status).toBe(404);
    expect(again.body.message).toBe("Event not found");
  });
});
