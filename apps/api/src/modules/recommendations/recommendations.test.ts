import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import { addItem, loginAdmin, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

// The recommendation workflow end to end: a fault is reported, the bookings it threatens get advice, the admin
// decides, the app carries it out. Monday 28 Dec 2026, 12:30 IST (in the lunch break: next working time 13:00).
const NOW = new Date("2026-12-28T12:30:00+05:30");

let ctx: TestContext;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

beforeAll(async () => {
  setClockForTests(NOW);
  ctx = await setupTestApp();
  admin = await loginAdmin(ctx);
});
afterAll(async () => {
  setClockForTests(null);
  await ctx.close();
});

let n = 0;
const room = (overrides: Record<string, unknown> = {}) =>
  addItem(admin, {
    name: `Room ${++n}`,
    category: "Rooms",
    kind: "room",
    seats: 40,
    floor: 1,
    quantity: 1,
    bookable: true,
    pricePerHour: 0,
    ...overrides,
  });
const inside = (parentId: string, equipmentType: string, overrides: Record<string, unknown> = {}) =>
  addItem(admin, {
    name: `${equipmentType} ${++n}`,
    category: "AV",
    kind: "equipment",
    equipmentType,
    parentId,
    quantity: 1,
    bookable: false,
    pricePerHour: null,
    ...overrides,
  });
const book = (agent: Agent, body: Record<string, unknown>) =>
  agent.post("/api/bookings").send({ date: "2026-12-28", ...body });
const report = (agent: Agent, body: Record<string, unknown>) =>
  agent
    .post("/api/tickets")
    .send({ title: "It is broken", description: "Not working at all since this morning", ...body });
const advice = async (ticketId: string) =>
  (await admin.agent.get(`/api/recommendations?ticketId=${ticketId}`)).body.recommendations as Array<{
    id: string;
    status: string;
    subject: { kind: string; id: string; itemName: string };
    latest: {
      recommended: string;
      recommendedTargetId: string | null;
      probabilityReady: number;
      rejected: Array<{ name: string; reasons: string[] }>;
      explanation: string;
      predictor: { tier: string };
    };
  }>;
const resolve = (ticketId: string) => admin.agent.patch(`/api/tickets/${ticketId}`).send({ status: "resolved" });

describe("a fault in a room with a booking (case 1)", () => {
  it("recommends moving to a free, big-enough, equipped room; accepting moves the booking and tells the member", async () => {
    const a = await room({ seats: 60 });
    const projector = await inside(a.id, "PROJECTOR");
    const b = await room({ seats: 50 });
    await inside(b.id, "PROJECTOR");
    const c = await room({ seats: 30 });
    await inside(c.id, "PROJECTOR");
    await room({ seats: 80 }); // no projector

    const student = await registerStudent(ctx, { name: "Asha Rao" });
    const booked = await book(student.agent, {
      itemId: a.id,
      slots: ["14:00"],
      purpose: "workshop",
      attendees: 40,
      needs: ["PROJECTOR"],
    });
    expect(booked.status).toBe(201);

    const ticket = (await report(student.agent, { itemId: projector.id, severity: "unusable" })).body.ticket;
    expect(ticket).toMatchObject({ faultType: "PROJECTOR", severity: "unusable" });

    const [rec] = await advice(ticket.id);
    expect(rec).toBeDefined();
    expect(rec!.status).toBe("needs_decision");
    // 1 working hour left (13:00–14:00) against a typical 2-hour projector repair.
    expect(rec!.latest.probabilityReady).toBeGreaterThan(0.1);
    expect(rec!.latest.probabilityReady).toBeLessThan(0.4);
    expect(rec!.latest.predictor.tier).toBe("starting_guess");
    expect(rec!.latest.recommended).toBe("move");
    expect(rec!.latest.recommendedTargetId).toBe(b.id);
    const rejected = Object.fromEntries(rec!.latest.rejected.map((r) => [r.name, r.reasons.join("; ")]));
    expect(rejected[c.name]).toMatch(/only 30 seats/);
    expect(Object.values(rejected).some((r) => /no working projector/.test(r))).toBe(true);
    expect(rec!.latest.explanation).toMatch(/Moving to Room/);

    // The fault is urgent: a decision is needed for something starting within 4 hours.
    expect((await admin.agent.get(`/api/tickets/${ticket.id}`)).body.ticket.priority).toBe("urgent");
    const notice = await ctx.db
      .collection("notifications")
      .findOne({ type: "recommendation", link: `/admin/tickets/${ticket.id}` });
    expect(notice!.title).toMatch(/Decision needed/);

    const decided = await admin.agent
      .post(`/api/recommendations/${rec!.id}/decide`)
      .send({ action: "move", targetId: b.id });
    expect(decided.status).toBe(200);
    expect(decided.body.recommendation).toMatchObject({ status: "closed", closedReason: `Moved to ${b.name}.` });
    expect(decided.body.recommendation.decision).toMatchObject({ action: "move", followedRecommendation: true });

    const mine = (await student.agent.get("/api/bookings/mine")).body.bookings[0];
    expect(mine.item.id).toBe(b.id);
    expect(mine.moves[0]).toMatchObject({ fromName: a.name, toName: b.name });
    expect(mine.price.total).toBe(booked.body.booking.price.total);
    const claims = await ctx.db
      .collection("slotclaims")
      .find({ bookingId: { $exists: true } })
      .toArray();
    expect(claims.some((cl) => String(cl.itemId) === b.id)).toBe(true);
    expect(claims.some((cl) => String(cl.itemId) === a.id)).toBe(false);
    expect(
      await ctx.db
        .collection("notifications")
        .findOne({ type: "booking_moved", title: `Your booking moved to ${b.name}` }),
    ).toBeTruthy();
    await resolve(ticket.id);
  });
});

describe("plenty of time (case 2)", () => {
  it("advises waiting and asks nothing of the admin", async () => {
    const r = await room();
    const student = await registerStudent(ctx);
    expect(
      (
        await book(student.agent, {
          itemId: r.id,
          date: "2026-12-30",
          slots: ["13:00"],
          purpose: "mentor_session",
          attendees: 4,
        })
      ).status,
    ).toBe(201);
    // A door fault reported on the room itself; Wednesday afternoon leaves ~11 working hours.
    const ticket = (await report(student.agent, { itemId: r.id, faultType: "DOOR", severity: "major" })).body.ticket;
    const [rec] = await advice(ticket.id);
    expect(rec!.latest.recommended).toBe("wait");
    expect(rec!.status).toBe("monitoring");
    expect((await admin.agent.get(`/api/tickets/${ticket.id}`)).body.ticket.priority).toBe("medium");
    // Fixed: the recommendation closes.
    await resolve(ticket.id);
    const [after] = await advice(ticket.id);
    expect(after).toMatchObject({ status: "closed", closedReason: "The repair is done, so the room is ready." });
  });
});

describe("a small fault (case 3)", () => {
  it("goes ahead as planned when the booking doesn't depend on what's broken", async () => {
    const r = await room({ seats: 8 });
    const light = await inside(r.id, "LIGHTING", { category: "Lights" });
    const student = await registerStudent(ctx);
    await book(student.agent, { itemId: r.id, slots: ["13:00"], purpose: "meeting", attendees: 6 });
    const ticket = (await report(student.agent, { itemId: light.id, severity: "minor" })).body.ticket;
    const [rec] = await advice(ticket.id);
    expect(rec!.latest.recommended).toBe("proceed");
    expect(rec!.status).toBe("monitoring");
    await resolve(ticket.id);
  });

  it("leaves bookings alone that don't need the broken equipment", async () => {
    const r = await room();
    const projector = await inside(r.id, "PROJECTOR");
    const student = await registerStudent(ctx);
    await book(student.agent, { itemId: r.id, slots: ["15:00"], purpose: "meeting", attendees: 5, needs: [] });
    const ticket = (await report(student.agent, { itemId: projector.id, severity: "unusable" })).body.ticket;
    expect(await advice(ticket.id)).toEqual([]);
    expect((await admin.agent.get(`/api/tickets/${ticket.id}`)).body.ticket.priority).toBe("low");
    await resolve(ticket.id);
  });
});

describe("a machine breaks (case 4)", () => {
  it("moves a booking to another unit of the same machine when it's free, otherwise suggests another time", async () => {
    const one = await addItem(admin, {
      name: "Laser cutter A",
      category: "Laser cutter",
      equipmentType: "MACHINE",
      quantity: 1,
    });
    const two = await addItem(admin, {
      name: "Laser cutter B",
      category: "Laser cutter",
      equipmentType: "MACHINE",
      quantity: 1,
    });
    const [x, y, z] = [await registerStudent(ctx), await registerStudent(ctx), await registerStudent(ctx)];
    await book(x.agent, { itemId: one.id, slots: ["14:00"] });
    await book(y.agent, { itemId: one.id, slots: ["15:00"] });
    await book(z.agent, { itemId: two.id, slots: ["15:00"] });
    const ticket = (await report(x.agent, { itemId: one.id, severity: "unusable" })).body.ticket;
    expect(ticket.faultType).toBe("MACHINE");
    const recs = await advice(ticket.id);
    expect(recs).toHaveLength(2);
    const byTime = recs.sort((p, q) => p.subject.id.localeCompare(q.subject.id));
    const at2 = byTime.find((r) => r.latest.recommendedTargetId === two.id);
    expect(at2!.latest.recommended).toBe("move");
    const at3 = byTime.find((r) => r !== at2)!;
    expect(at3.latest.recommended).not.toBe("move");
    expect(at3.latest.rejected.find((r) => r.name === two.name)!.reasons.join()).toMatch(/booked/);
    await resolve(ticket.id);
  });
});

describe("a power cut in a lab (case 5)", () => {
  it("puts the machines inside at risk and never suggests carrying on", async () => {
    const lab = await room({ name: "Electronics Lab", bookable: false, pricePerHour: null });
    const station = await addItem(admin, {
      name: "Soldering station 1",
      category: "Soldering",
      equipmentType: "MACHINE",
      parentId: lab.id,
      quantity: 1,
    });
    const student = await registerStudent(ctx);
    await book(student.agent, { itemId: station.id, slots: ["14:00"] });
    const ticket = (await report(student.agent, { itemId: lab.id, faultType: "POWER", severity: "unusable" })).body
      .ticket;
    const [rec] = await advice(ticket.id);
    expect(rec!.subject.itemName).toBe("Soldering station 1");
    expect(rec!.latest.recommended).not.toBe("proceed");
    await resolve(ticket.id);
  });
});

describe("events in rooms (case 6)", () => {
  it("holds the room against member bookings and weighs the event when the room has a fault", async () => {
    const hall = await room({ name: "Auditorium", seats: 150 });
    const audio = await inside(hall.id, "AUDIO", { category: "Sound" });
    const created = await admin.agent.post("/api/events?publish=true").send({
      title: "Build for Bengaluru",
      type: "Hackathon",
      summary: "A 24-hour hackathon on civic problems.",
      startsAt: "2026-12-29T09:00:00+05:30",
      endsAt: "2026-12-29T15:00:00+05:30",
      roomId: hall.id,
      expectedAttendance: 120,
    });
    expect(created.status).toBe(201);
    expect(created.body.event).toMatchObject({ roomId: hall.id, roomName: "Auditorium" });

    const student = await registerStudent(ctx);
    const blocked = await book(student.agent, {
      itemId: hall.id,
      date: "2026-12-29",
      slots: ["10:20"],
      purpose: "meeting",
      attendees: 5,
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/reserved for "Build for Bengaluru"/);
    const day = await student.agent.get(`/api/bookings/availability?itemId=${hall.id}&date=2026-12-29`);
    expect(day.body.availability.slots[0]).toMatchObject({ start: "08:00", open: true, reservedFor: null });
    expect(day.body.availability.slots[1]).toMatchObject({
      start: "09:00",
      open: false,
      reservedFor: "Build for Bengaluru",
    });

    const ticket = (await report(student.agent, { itemId: audio.id, severity: "unusable" })).body.ticket;
    const [rec] = await advice(ticket.id);
    expect(rec!.subject).toMatchObject({ kind: "event", itemName: "Auditorium" });
    await resolve(ticket.id);
  });
});

describe("decisions and changes (cases 7, 9, 10)", () => {
  it("asks for a reason when the admin doesn't follow the advice, and records it", async () => {
    const a = await room();
    const projector = await inside(a.id, "PROJECTOR");
    const b = await room();
    await inside(b.id, "PROJECTOR");
    const student = await registerStudent(ctx);
    await book(student.agent, {
      itemId: a.id,
      slots: ["14:00"],
      purpose: "workshop",
      attendees: 30,
      needs: ["PROJECTOR"],
    });
    const ticket = (await report(student.agent, { itemId: projector.id, severity: "unusable" })).body.ticket;
    const [rec] = await advice(ticket.id);
    expect(rec!.latest.recommended).toBe("move");

    const noReason = await admin.agent.post(`/api/recommendations/${rec!.id}/decide`).send({ action: "wait" });
    expect(noReason.status).toBe(400);
    const waited = await admin.agent
      .post(`/api/recommendations/${rec!.id}/decide`)
      .send({ action: "wait", reason: "Technician on site, 15-minute fix" });
    expect(waited.body.recommendation).toMatchObject({
      status: "monitoring",
      decision: { action: "wait", followedRecommendation: false, reason: "Technician on site, 15-minute fix" },
    });
    // A room that's no longer free can't be chosen.
    const someone = await registerStudent(ctx);
    expect(
      (await book(someone.agent, { itemId: b.id, slots: ["14:00"], purpose: "meeting", attendees: 3 })).status,
    ).toBe(201);
    const stale = await admin.agent
      .post(`/api/recommendations/${rec!.id}/decide`)
      .send({ action: "move", targetId: b.id });
    expect(stale.status).toBe(409);
    await resolve(ticket.id);
  });

  it("reschedules a member booking by cancelling it with a message to book again", async () => {
    const a = await room({ seats: 100 });
    const projector = await inside(a.id, "PROJECTOR");
    const student = await registerStudent(ctx);
    const booked = await book(student.agent, {
      itemId: a.id,
      slots: ["13:00"],
      purpose: "pitch",
      attendees: 90,
      needs: ["PROJECTOR"],
    });
    const ticket = (await report(student.agent, { itemId: projector.id, severity: "unusable" })).body.ticket;
    const [rec] = await advice(ticket.id);
    // Nothing else seats 90: moving is impossible.
    expect(rec!.latest.recommended).toBe("reschedule");
    const done = await admin.agent.post(`/api/recommendations/${rec!.id}/decide`).send({ action: "reschedule" });
    expect(done.body.recommendation.status).toBe("closed");
    const after = (await student.agent.get("/api/bookings/mine")).body.bookings.find(
      (b: { id: string }) => b.id === booked.body.booking.id,
    );
    expect(after.status).toBe("cancelled");
    expect(after.cancellation.reason).toMatch(/Please book another time/);
    await resolve(ticket.id);
  });
});

describe("booking something that already has a fault (case 8)", () => {
  it("warns the member and gives the admin a recommendation for the new booking", async () => {
    const r = await room();
    const projector = await inside(r.id, "PROJECTOR");
    const reporter = await registerStudent(ctx);
    const ticket = (await report(reporter.agent, { itemId: projector.id, severity: "major" })).body.ticket;
    expect(await advice(ticket.id)).toEqual([]);
    const student = await registerStudent(ctx);
    const booked = await book(student.agent, {
      itemId: r.id,
      slots: ["15:00"],
      purpose: "workshop",
      attendees: 10,
      needs: ["PROJECTOR"],
    });
    expect(booked.body.booking.openIssue).toMatchObject({ reference: ticket.reference });
    expect(await advice(ticket.id)).toHaveLength(1);
    await resolve(ticket.id);
  });

  it("asks for purpose and attendees on room bookings only", async () => {
    const r = await room({ seats: 10 });
    const student = await registerStudent(ctx);
    const missing = await book(student.agent, { itemId: r.id, slots: ["09:00"], date: "2026-12-29" });
    expect(missing.status).toBe(400);
    const tooMany = await book(student.agent, {
      itemId: r.id,
      slots: ["09:00"],
      date: "2026-12-29",
      purpose: "meeting",
      attendees: 12,
    });
    expect(tooMany.body.message).toMatch(/seats 10/);
    const noProjector = await book(student.agent, {
      itemId: r.id,
      slots: ["09:00"],
      date: "2026-12-29",
      purpose: "meeting",
      attendees: 3,
      needs: ["PROJECTOR"],
    });
    expect(noProjector.body.message).toMatch(/has no projector/);
  });
});

describe("repair estimates", () => {
  it("lets the admin set starting guesses and shows what has been learned", async () => {
    const list = await admin.agent.get("/api/recommendations/estimates");
    if (list.status !== 200) throw new Error(JSON.stringify(list.body));
    const projector = list.body.estimates.find((e: { faultType: string }) => e.faultType === "PROJECTOR");
    expect(projector.resolvedCount).toBeGreaterThan(0);
    const saved = await admin.agent.put("/api/recommendations/estimates").send({ typicalHours: { HVAC: 5 } });
    expect(saved.body.estimates.find((e: { faultType: string }) => e.faultType === "HVAC").startingGuessHours).toBe(5);
    const student = await registerStudent(ctx);
    expect((await student.agent.get("/api/recommendations")).status).toBe(403);
  });
});
