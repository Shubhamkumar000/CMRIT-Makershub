import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import { addItem, loginAdmin, newObjectId, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

const START = new Date("2026-12-28T07:00:00+05:30");
const at = (local: string) => new Date(`${local}+05:30`);
const PHOTO = "https://res.cloudinary.com/makershub-test/image/upload/v1/cmrit-makerspace/attachments/a.jpg";

let ctx: TestContext;
let admin: Awaited<ReturnType<typeof loginAdmin>>;
let student: Awaited<ReturnType<typeof registerStudent>>;

beforeAll(async () => {
  setClockForTests(START);
  // A Cloudinary account name so photo URLs can be checked (nothing is uploaded in these tests).
  ctx = await setupTestApp({
    CLOUDINARY_CLOUD_NAME: "makershub-test",
    CLOUDINARY_API_KEY: "key",
    CLOUDINARY_API_SECRET: "secret",
  });
  admin = await loginAdmin(ctx);
  student = await registerStudent(ctx, { name: "Asha Rao" });
});
afterEach(() => setClockForTests(START));
afterAll(async () => {
  setClockForTests(null);
  await ctx.close();
});

const issue = { title: "Projector not working", description: "No picture on the screen at all" };
const raise = (agent: Agent, body: Record<string, unknown>) => agent.post("/api/tickets").send(body);

describe("raising a ticket", () => {
  it("links a catalogue item, numbers the ticket and notifies the admin", async () => {
    const projector = await addItem(admin, {
      name: "Projector",
      category: "AV",
      location: "Seminar Room A",
      bookable: false,
      pricePerHour: null,
    });
    const res = await raise(student.agent, { ...issue, itemId: projector.id, photos: [PHOTO], priority: "urgent" });
    expect(res.status).toBe(201);
    expect(res.body.ticket).toMatchObject({
      title: "Projector not working",
      item: { id: projector.id, name: "Projector", category: "AV", location: "Seminar Room A" },
      status: "open",
      priority: null,
      photos: [PHOTO],
      reporter: { name: "Asha Rao", email: student.email },
      history: [expect.objectContaining({ action: "created", to: "open" })],
    });
    expect(res.body.ticket.reference).toMatch(/^TKT-\d{5}$/);

    const notice = await ctx.db.collection("notifications").findOne({ type: "ticket_created" });
    expect(notice).toMatchObject({ link: `/admin/tickets/${res.body.ticket.id}` });
    expect(notice!.title).toBe(`New ticket ${res.body.ticket.reference}: Projector not working`);
  });

  it("accepts something not in the catalogue when it says where", async () => {
    const res = await raise(student.agent, { ...issue, title: "Water leak", location: "Incubation centre, 2nd floor" });
    expect(res.status).toBe(201);
    expect(res.body.ticket).toMatchObject({ item: null, location: "Incubation centre, 2nd floor" });
    expect((await raise(student.agent, issue)).body.message).toBe("Say where the issue is");
  });

  it("only takes items from the live catalogue and photos uploaded through the form", async () => {
    const unknown = await raise(student.agent, { ...issue, itemId: newObjectId() });
    expect(unknown.body.message).toBe("Pick an item from the list");

    const archived = await addItem(admin, { name: "Old printer" });
    await admin.agent.patch(`/api/inventory/${archived.id}`).send({ status: "archived" });
    expect((await raise(student.agent, { ...issue, itemId: archived.id })).status).toBe(400);

    const external = await raise(student.agent, { ...issue, location: "Lab", photos: ["https://evil.example/x.png"] });
    expect(external.body.message).toBe("Photos must be uploaded through the form");
  });

  it("is for members", async () => {
    expect((await raise(admin.agent, { ...issue, location: "Lab" })).status).toBe(403);
    expect((await ctx.api.post("/api/tickets").send({ ...issue, location: "Lab" })).status).toBe(401);
  });
});

describe("working a ticket", () => {
  it("moves through the statuses with history and keeps the reporter informed", async () => {
    const ticket = (await raise(student.agent, { ...issue, location: "Lab 2" })).body.ticket;

    const progress = await admin.agent
      .patch(`/api/tickets/${ticket.id}`)
      .send({ status: "in-progress", assignedTo: "Ramesh (lab assistant)", note: "Checking the cable today" });
    expect(progress.status).toBe(200);
    expect(progress.body.ticket).toMatchObject({ status: "in-progress", assignedTo: "Ramesh (lab assistant)" });
    expect(progress.body.ticket.comments.at(-1)).toMatchObject({
      body: "Checking the cable today",
      author: { role: "admin" },
    });
    expect(progress.body.ticket.history.map((h: { action: string }) => h.action)).toEqual([
      "created",
      "status",
      "assigned",
    ]);

    const mine = await student.agent.get("/api/notifications");
    expect(mine.body.notifications[0]).toMatchObject({
      type: "ticket_status_changed",
      title: `${ticket.reference} is now In progress`,
      body: "Checking the cable today",
      link: `/tickets/${ticket.id}`,
    });
  });

  it("lets the reporter and the admin talk on the ticket", async () => {
    const ticket = (await raise(student.agent, { ...issue, location: "Lab 3" })).body.ticket;
    const question = await admin.agent.post(`/api/tickets/${ticket.id}/comments`).send({ body: "Which projector?" });
    expect(question.status).toBe(201);
    const answer = await student.agent
      .post(`/api/tickets/${ticket.id}/comments`)
      .send({ body: "The one near the door" });
    expect(answer.body.ticket.comments.map((c: { body: string }) => c.body)).toEqual([
      "Which projector?",
      "The one near the door",
    ]);

    const other = await registerStudent(ctx);
    expect((await other.agent.get(`/api/tickets/${ticket.id}`)).status).toBe(404);
    expect((await other.agent.post(`/api/tickets/${ticket.id}/comments`).send({ body: "hi" })).status).toBe(404);
  });

  it("can be reopened for 7 days after it is resolved, then closes on its own", async () => {
    const ticket = (await raise(student.agent, { ...issue, location: "Lab 4" })).body.ticket;
    await admin.agent.patch(`/api/tickets/${ticket.id}`).send({ status: "resolved" });

    const view = (await student.agent.get(`/api/tickets/${ticket.id}`)).body.ticket;
    expect(view).toMatchObject({ status: "resolved", canReopen: true });
    expect(view.reopenableUntil).toBe(at("2027-01-04T07:00:00").toISOString());

    setClockForTests(at("2027-01-01T10:00:00"));
    const reopened = await student.agent.post(`/api/tickets/${ticket.id}/reopen`).send({ reason: "Still flickering" });
    expect(reopened.status).toBe(200);
    expect(reopened.body.ticket).toMatchObject({ status: "open", canReopen: false });
    expect(reopened.body.ticket.comments.at(-1).body).toBe("Reopened: Still flickering");

    await admin.agent.patch(`/api/tickets/${ticket.id}`).send({ status: "resolved" });
    setClockForTests(at("2027-01-08T10:00:01"));
    const closed = (await student.agent.get(`/api/tickets/${ticket.id}`)).body.ticket;
    expect(closed).toMatchObject({ status: "closed", canReopen: false, canComment: false });
    expect(closed.history.at(-1)).toMatchObject({ action: "auto-closed", by: { role: "system" } });

    const late = await student.agent.post(`/api/tickets/${ticket.id}/reopen`).send({ reason: "Broken again" });
    expect(late.status).toBe(409);
    expect(late.body.message).toMatch(/within 7 days/);
    expect((await student.agent.post(`/api/tickets/${ticket.id}/comments`).send({ body: "hello" })).status).toBe(409);
  });

  it("refuses to reopen tickets that are not resolved", async () => {
    const ticket = (await raise(student.agent, { ...issue, location: "Lab 5" })).body.ticket;
    const res = await student.agent.post(`/api/tickets/${ticket.id}/reopen`).send({ reason: "why not" });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Only resolved tickets can be reopened");
  });
});

describe("admin list", () => {
  it("filters by status and searches, with counts per status", async () => {
    const res = await admin.agent.get("/api/tickets?status=active&q=asha");
    expect(res.status).toBe(200);
    expect(res.body.tickets.length).toBeGreaterThan(0);
    expect(res.body.tickets.every((t: { status: string }) => ["open", "in-progress"].includes(t.status))).toBe(true);
    expect(res.body.statusCounts.open).toBeGreaterThan(0);
    expect((await student.agent.get("/api/tickets")).status).toBe(403);
  });
});

describe("impact on bookings", () => {
  it("shows the upcoming bookings of the room a broken item sits in", async () => {
    const room = await addItem(admin, { name: "Seminar Room B", category: "Rooms", quantity: 1, pricePerHour: 200 });
    const projector = await addItem(admin, {
      name: "Projector B",
      category: "AV",
      quantity: 1,
      bookable: false,
      pricePerHour: null,
      parentId: room.id,
    });
    const organiser = await registerStudent(ctx, { name: "Event Lead" });
    await organiser.agent.post("/api/bookings").send({ itemId: room.id, date: "2026-12-28", slots: ["15:00"] });
    // Outside the 48-hour horizon:
    await organiser.agent.post("/api/bookings").send({ itemId: room.id, date: "2026-12-31", slots: ["15:00"] });

    const ticket = (await raise(student.agent, { ...issue, itemId: projector.id })).body.ticket;
    const res = await admin.agent.get(`/api/tickets/${ticket.id}/impact`);
    expect(res.status).toBe(200);
    expect(res.body.impact.affectedItems.map((i: { name: string }) => i.name)).toEqual([
      "Projector B",
      "Seminar Room B",
    ]);
    expect(res.body.impact.bookings).toEqual([
      expect.objectContaining({
        itemName: "Seminar Room B",
        customerName: "Event Lead",
        startsAt: at("2026-12-28T15:00:00").toISOString(),
      }),
    ]);
    expect((await student.agent.get(`/api/tickets/${ticket.id}/impact`)).status).toBe(403);
  });

  it("counts the bookings of machines inside a room when the room itself has a problem", async () => {
    const lab = await addItem(admin, {
      name: "Electronics Lab",
      category: "Rooms",
      bookable: false,
      pricePerHour: null,
    });
    const station = await addItem(admin, { name: "Soldering station", category: "Tools", parentId: lab.id });
    const maker = await registerStudent(ctx, { name: "Lab User" });
    await maker.agent.post("/api/bookings").send({ itemId: station.id, date: "2026-12-28", slots: ["14:00"] });

    const ticket = (await raise(student.agent, { ...issue, title: "Lab power is out", itemId: lab.id })).body.ticket;
    const res = await admin.agent.get(`/api/tickets/${ticket.id}/impact`);
    expect(res.body.impact.affectedItems.map((i: { name: string }) => i.name)).toEqual([
      "Electronics Lab",
      "Soldering station",
    ]);
    expect(res.body.impact.bookings).toEqual([
      expect.objectContaining({ itemName: "Soldering station", customerName: "Lab User" }),
    ]);
  });
});

describe("small rules", () => {
  it("refuses items that are hidden from reporting, and lets the admin send just a note", async () => {
    const hidden = await addItem(admin, {
      name: "Hidden switchboard",
      bookable: false,
      reportable: false,
      pricePerHour: null,
    });
    expect((await raise(student.agent, { ...issue, itemId: hidden.id })).status).toBe(400);

    const ticket = (await raise(student.agent, { ...issue, location: "Library" })).body.ticket;
    const noted = await admin.agent.patch(`/api/tickets/${ticket.id}`).send({ note: "Looking into it" });
    expect(noted.status).toBe(200);
    expect(noted.body.ticket.comments.at(-1).body).toBe("Looking into it");
  });
});
