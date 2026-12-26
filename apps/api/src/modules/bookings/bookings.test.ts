import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import { addItem, loginAdmin, newObjectId, registerMember, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

// Monday 28 Dec 2026, 7:00 AM IST. Sundays are closed by default; 3 Jan 2027 is a Sunday.
const MONDAY_7AM = new Date("2026-12-28T07:00:00+05:30");
const at = (local: string) => new Date(`${local}+05:30`);

let ctx: TestContext;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

beforeAll(async () => {
  ctx = await setupTestApp();
  admin = await loginAdmin(ctx);
});
afterAll(async () => {
  setClockForTests(null);
  await ctx.close();
});
afterEach(() => setClockForTests(MONDAY_7AM));
setClockForTests(MONDAY_7AM);

const book = (agent: Agent, body: Record<string, unknown>) => agent.post("/api/bookings").send(body);
const setDiscount = (percent: number, extra: Record<string, unknown> = {}) =>
  admin.agent
    .put("/api/settings/booking")
    .send({ cmritDiscountPercent: percent, closedWeekdays: [0], closedDates: [], ...extra });

describe("availability", () => {
  it("lists the day's slots with free units, publicly", async () => {
    const item = await addItem(admin, { quantity: 3 });
    const res = await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2026-12-28`);
    expect(res.status).toBe(200);
    expect(res.body.availability.closedReason).toBeNull();
    expect(res.body.availability.slots.map((s: { start: string }) => s.start)).toEqual([
      "08:00",
      "09:00",
      "10:20",
      "11:20",
      "13:00",
      "14:00",
      "15:00",
    ]);
    expect(res.body.availability.slots[0]).toMatchObject({ capacity: 3, booked: 0, free: 3, open: true, mine: false });
  });

  it("says when the MakerSpace is closed", async () => {
    const item = await addItem(admin);
    const res = await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2027-01-03`);
    expect(res.body.availability.closedReason).toBe("The MakerSpace is closed on Sundays.");
    expect(res.body.availability.slots.every((s: { open: boolean }) => !s.open)).toBe(true);
  });

  it("hides items that are not bookable", async () => {
    const item = await addItem(admin, { bookable: false, pricePerHour: null });
    expect((await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2026-12-28`)).status).toBe(404);
  });
});

describe("creating a booking", () => {
  it("prices it on the server, snapshots the profile and notifies the admin", async () => {
    const item = await addItem(admin, { name: "3D printer", pricePerHour: 150 });
    const member = await registerMember(ctx, "visitor", { name: "Ravi Kumar" });

    const res = await book(member.agent, {
      itemId: item.id,
      date: "2026-12-28",
      slots: ["14:00", "13:00"],
      fee: 1,
      total: 1,
      price: { total: 1 },
    });
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      item: { id: item.id, name: "3D printer" },
      date: "2026-12-28",
      slots: [
        { start: "13:00", end: "14:00" },
        { start: "14:00", end: "15:00" },
      ],
      startsAt: at("2026-12-28T13:00:00").toISOString(),
      endsAt: at("2026-12-28T15:00:00").toISOString(),
      customer: { name: "Ravi Kumar", email: member.email, phone: "9876543210", accountType: "visitor" },
      price: { pricePerHour: 150, hours: 2, subtotal: 300, offerApplied: false, discount: 0, total: 300 },
      status: "confirmed",
      state: "upcoming",
      paymentStatus: "pending",
      canCancel: true,
    });
    expect(res.body.booking.invoiceNumber).toMatch(/^MH-2026-\d{5}$/);

    const notice = await ctx.db.collection("notifications").findOne({ type: "booking_created" });
    expect(notice).toMatchObject({ title: "New booking: 3D printer", link: "/admin/bookings" });
  });

  it("gives consecutive invoice numbers", async () => {
    const item = await addItem(admin, { quantity: 5 });
    const a = await registerStudent(ctx);
    const b = await registerStudent(ctx);
    const first = await book(a.agent, { itemId: item.id, date: "2026-12-29", slots: ["08:00"] });
    const second = await book(b.agent, { itemId: item.id, date: "2026-12-29", slots: ["08:00"] });
    const number = (res: typeof first) => Number(res.body.booking.invoiceNumber.slice(-5));
    expect(number(second)).toBe(number(first) + 1);
  });

  it("is for members only", async () => {
    const item = await addItem(admin);
    const body = { itemId: item.id, date: "2026-12-28", slots: ["08:00"] };
    expect((await ctx.api.post("/api/bookings").send(body)).status).toBe(401);
    expect((await book(admin.agent, body)).status).toBe(403);
  });

  it("refuses unknown items and items that are not bookable", async () => {
    const member = await registerStudent(ctx);
    const notBookable = await addItem(admin, { bookable: false, pricePerHour: null });
    for (const itemId of [newObjectId(), notBookable.id]) {
      const res = await book(member.agent, { itemId, date: "2026-12-28", slots: ["08:00"] });
      expect(res.status).toBe(404);
    }
  });
});

describe("the CMRIT offer", () => {
  it("applies the admin's discount for students and faculty who ask for it", async () => {
    await setDiscount(40);
    const item = await addItem(admin, { pricePerHour: 150, quantity: 5 });
    const student = await registerMember(ctx, "student");
    const faculty = await registerMember(ctx, "faculty");

    const quote = await student.agent
      .post("/api/bookings/quote")
      .send({ itemId: item.id, date: "2026-12-30", slots: ["08:00"], applyOffer: true });
    expect(quote.body.quote).toMatchObject({ offerEligible: true, price: { discount: 60, total: 90 } });

    const withOffer = await book(faculty.agent, {
      itemId: item.id,
      date: "2026-12-30",
      slots: ["08:00"],
      applyOffer: true,
    });
    expect(withOffer.body.booking.price).toMatchObject({
      offerApplied: true,
      discountPercent: 40,
      discount: 60,
      total: 90,
    });

    const without = await book(student.agent, { itemId: item.id, date: "2026-12-30", slots: ["09:00"] });
    expect(without.body.booking.price).toMatchObject({ offerApplied: false, total: 150 });
    await setDiscount(0);
  });

  it("is refused to visitors", async () => {
    await setDiscount(40);
    const item = await addItem(admin);
    const visitor = await registerMember(ctx, "visitor");
    const quote = await visitor.agent
      .post("/api/bookings/quote")
      .send({ itemId: item.id, date: "2026-12-30", slots: ["08:00"] });
    expect(quote.body.quote.offerEligible).toBe(false);
    const res = await book(visitor.agent, { itemId: item.id, date: "2026-12-30", slots: ["08:00"], applyOffer: true });
    expect(res.status).toBe(403);
    await setDiscount(0);
  });

  it("does nothing while the discount is 0", async () => {
    const item = await addItem(admin);
    const student = await registerStudent(ctx);
    const res = await book(student.agent, { itemId: item.id, date: "2026-12-30", slots: ["08:00"], applyOffer: true });
    expect(res.body.booking.price).toMatchObject({ offerApplied: false, discount: 0, total: 150 });
  });
});

describe("capacity", () => {
  it("never gives out more units than the item has", async () => {
    const item = await addItem(admin, { quantity: 2 });
    const members = await Promise.all([registerStudent(ctx), registerStudent(ctx), registerStudent(ctx)]);
    const body = { itemId: item.id, date: "2026-12-31", slots: ["13:00"] };
    expect((await book(members[0]!.agent, body)).status).toBe(201);
    expect((await book(members[1]!.agent, body)).status).toBe(201);
    const third = await book(members[2]!.agent, body);
    expect(third.status).toBe(409);
    expect(third.body.message).toBe("Laser cutter is fully booked at 1:00 PM. Pick another slot.");

    const day = await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2026-12-31`);
    expect(day.body.availability.slots[4]).toMatchObject({ start: "13:00", booked: 2, free: 0 });
  });

  it("holds under a burst of simultaneous requests for the last units", async () => {
    const item = await addItem(admin, { quantity: 3 });
    const members = await Promise.all(Array.from({ length: 12 }, () => registerStudent(ctx)));
    const results = await Promise.all(
      members.map((m) => book(m.agent, { itemId: item.id, date: "2027-01-01", slots: ["10:20", "11:20"] })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);

    // Three units per slot, each held once, all by confirmed bookings.
    const claims = await ctx.db
      .collection("slotclaims")
      .find({ itemId: new (await import("mongodb")).ObjectId(item.id) })
      .toArray();
    expect(claims).toHaveLength(6);
    const units = (slot: string) =>
      claims
        .filter((c) => c.slotStart.toISOString() === slot)
        .map((c) => c.unit)
        .sort();
    expect(units(at("2027-01-01T10:20:00").toISOString())).toEqual([0, 1, 2]);
    expect(units(at("2027-01-01T11:20:00").toISOString())).toEqual([0, 1, 2]);
  });

  it("books a run of slots all together or not at all", async () => {
    const item = await addItem(admin, { quantity: 1 });
    const first = await registerStudent(ctx);
    const second = await registerStudent(ctx);
    expect((await book(first.agent, { itemId: item.id, date: "2026-12-29", slots: ["14:00"] })).status).toBe(201);

    const res = await book(second.agent, { itemId: item.id, date: "2026-12-29", slots: ["13:00", "14:00"] });
    expect(res.status).toBe(409);
    // 13:00 was free, but it was not left half-booked.
    const day = await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2026-12-29`);
    expect(day.body.availability.slots[4]).toMatchObject({ start: "13:00", free: 1 });
  });

  it("refuses bookings while every unit is out of service", async () => {
    const item = await addItem(admin, { quantity: 1, unitsOutOfService: 1 });
    const member = await registerStudent(ctx);
    const res = await book(member.agent, { itemId: item.id, date: "2026-12-29", slots: ["08:00"] });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Laser cutter is out of service at the moment");
  });
});

describe("one booking per person per slot", () => {
  it("refuses a second booking in the same slot, even of another item", async () => {
    const printer = await addItem(admin, { name: "3D printer" });
    const laser = await addItem(admin, { name: "Laser" });
    const member = await registerStudent(ctx);
    expect(
      (await book(member.agent, { itemId: printer.id, date: "2026-12-30", slots: ["13:00", "14:00"] })).status,
    ).toBe(201);
    const clash = await book(member.agent, { itemId: laser.id, date: "2026-12-30", slots: ["14:00"] });
    expect(clash.status).toBe(409);
    expect(clash.body.message).toMatch(/already have a booking at 2:00 PM/);

    // A different slot is fine.
    expect((await book(member.agent, { itemId: laser.id, date: "2026-12-30", slots: ["15:00"] })).status).toBe(201);
    const day = await member.agent.get(`/api/bookings/availability?itemId=${laser.id}&date=2026-12-30`);
    expect(
      day.body.availability.slots.filter((s: { mine: boolean }) => s.mine).map((s: { start: string }) => s.start),
    ).toEqual(["13:00", "14:00", "15:00"]);
    // The slots held on the printer say so, instead of "Your booking" on the laser's page.
    const heldElsewhere = day.body.availability.slots
      .filter((s: { mineElsewhere: string | null }) => s.mineElsewhere)
      .map((s: { start: string; mineElsewhere: string }) => `${s.start} ${s.mineElsewhere}`);
    expect(heldElsewhere).toEqual(["13:00 3D printer", "14:00 3D printer"]);
  });

  it("lets only one of two simultaneous requests from the same person through", async () => {
    const a = await addItem(admin, { name: "A" });
    const b = await addItem(admin, { name: "B" });
    const member = await registerStudent(ctx);
    const results = await Promise.all([
      book(member.agent, { itemId: a.id, date: "2026-12-31", slots: ["09:00"] }),
      book(member.agent, { itemId: b.id, date: "2026-12-31", slots: ["09:00"] }),
      book(member.agent, { itemId: a.id, date: "2026-12-31", slots: ["09:00"] }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });
});

describe("the booking window and calendar", () => {
  it("refuses slots that have started, and allows the next one", async () => {
    setClockForTests(at("2026-12-28T08:30:00"));
    const item = await addItem(admin);
    const member = await registerStudent(ctx);
    const started = await book(member.agent, { itemId: item.id, date: "2026-12-28", slots: ["08:00"] });
    expect(started.status).toBe(400);
    expect(started.body.message).toBe("This slot has already started. Pick a later slot.");
    expect((await book(member.agent, { itemId: item.id, date: "2026-12-28", slots: ["09:00"] })).status).toBe(201);
  });

  it("allows up to seven days ahead", async () => {
    const item = await addItem(admin, { quantity: 1 });
    const member = await registerStudent(ctx);
    // Now is Mon 28 Dec 7:00 AM: Mon 4 Jan 7:00 AM is the limit.
    const tooFar = await book(member.agent, { itemId: item.id, date: "2027-01-04", slots: ["08:00"] });
    expect(tooFar.status).toBe(400);
    expect(tooFar.body.message).toBe("Slots can be booked up to 7 days ahead.");
    setClockForTests(at("2026-12-28T08:00:00"));
    expect((await book(member.agent, { itemId: item.id, date: "2027-01-04", slots: ["08:00"] })).status).toBe(201);
  });

  it("refuses closed weekdays and holidays set by the admin", async () => {
    const item = await addItem(admin);
    const member = await registerStudent(ctx);
    const sunday = await book(member.agent, { itemId: item.id, date: "2027-01-03", slots: ["08:00"] });
    expect(sunday.body.message).toBe("The MakerSpace is closed on Sundays.");

    await setDiscount(0, { closedDates: ["2027-01-01"] });
    const holiday = await book(member.agent, { itemId: item.id, date: "2027-01-01", slots: ["08:00"] });
    expect(holiday.status).toBe(400);
    expect(holiday.body.message).toMatch(/holiday/);
    await setDiscount(0);
  });

  it("refuses breaks, closing time and gaps", async () => {
    const item = await addItem(admin);
    const member = await registerStudent(ctx);
    for (const slots of [["10:00"], ["12:20"], ["16:00"], ["08:00", "10:20"]]) {
      const res = await book(member.agent, { itemId: item.id, date: "2026-12-29", slots });
      expect(res.status).toBe(400);
    }
  });
});

describe("cancelling", () => {
  it("frees the slot for someone else", async () => {
    const item = await addItem(admin, { quantity: 1 });
    const first = await registerStudent(ctx);
    const second = await registerStudent(ctx);
    const body = { itemId: item.id, date: "2026-12-29", slots: ["15:00"] };
    const booking = (await book(first.agent, body)).body.booking;
    expect((await book(second.agent, body)).status).toBe(409);

    const cancelled = await first.agent.post(`/api/bookings/${booking.id}/cancel`).send({});
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.booking).toMatchObject({
      status: "cancelled",
      state: "cancelled",
      cancellation: { by: "member" },
    });
    expect((await book(second.agent, body)).status).toBe(201);
    expect((await first.agent.post(`/api/bookings/${booking.id}/cancel`).send({})).status).toBe(409);
  });

  it("stops members cancelling within an hour of the start; the admin still can", async () => {
    const item = await addItem(admin);
    const member = await registerStudent(ctx);
    const booking = (await book(member.agent, { itemId: item.id, date: "2026-12-28", slots: ["13:00"] })).body.booking;

    setClockForTests(at("2026-12-28T12:00:00"));
    expect((await member.agent.get(`/api/bookings/${booking.id}`)).body.booking.canCancel).toBe(true);
    setClockForTests(at("2026-12-28T12:00:01"));
    expect((await member.agent.get(`/api/bookings/${booking.id}`)).body.booking.canCancel).toBe(false);
    const late = await member.agent.post(`/api/bookings/${booking.id}/cancel`).send({});
    expect(late.status).toBe(409);
    expect(late.body.message).toMatch(/up to 1 hour before/);

    const byAdmin = await admin.agent
      .post(`/api/bookings/${booking.id}/cancel`)
      .send({ reason: "Machine maintenance" });
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.booking.cancellation).toMatchObject({ by: "admin", reason: "Machine maintenance" });
    const notice = await ctx.db
      .collection("notifications")
      .findOne({ userId: new (await import("mongodb")).ObjectId(member.user.id), type: "booking_cancelled" });
    expect(notice).toMatchObject({ title: "Your booking for Laser cutter was cancelled" });
  });

  it("keeps other people's bookings private", async () => {
    const item = await addItem(admin);
    const owner = await registerStudent(ctx);
    const other = await registerStudent(ctx);
    const booking = (await book(owner.agent, { itemId: item.id, date: "2026-12-29", slots: ["08:00"] })).body.booking;
    expect((await other.agent.get(`/api/bookings/${booking.id}`)).status).toBe(404);
    expect((await other.agent.post(`/api/bookings/${booking.id}/cancel`).send({})).status).toBe(404);
    expect((await admin.agent.get(`/api/bookings/${booking.id}`)).status).toBe(200);
  });
});

describe("states over time and the catalogue's free-now count", () => {
  it("moves from upcoming to in progress to completed, and the unit frees up after the slot", async () => {
    const item = await addItem(admin, { quantity: 2 });
    const member = await registerStudent(ctx);
    const booking = (await book(member.agent, { itemId: item.id, date: "2026-12-28", slots: ["13:00"] })).body.booking;
    const view = async () => (await member.agent.get(`/api/bookings/${booking.id}`)).body.booking.state;
    const freeNow = async () => (await ctx.api.get(`/api/inventory/${item.id}`)).body.item.freeNow;

    expect(await view()).toBe("upcoming");
    expect(await freeNow()).toBeNull(); // 7:00 AM, before opening

    setClockForTests(at("2026-12-28T13:30:00"));
    expect(await view()).toBe("in-progress");
    expect(await freeNow()).toBe(1);

    setClockForTests(at("2026-12-28T14:05:00"));
    expect(await view()).toBe("completed");
    expect(await freeNow()).toBe(2);
  });
});

describe("admin", () => {
  it("can't record a cancelled booking as paid", async () => {
    const item = await addItem(admin, { quantity: 2 });
    const member = await registerStudent(ctx);
    const booking = (await book(member.agent, { itemId: item.id, date: "2026-12-30", slots: ["15:00"] })).body.booking;
    await admin.agent.post(`/api/bookings/${booking.id}/cancel`).send({ reason: "Maintenance" });
    const paid = await admin.agent.patch(`/api/bookings/${booking.id}/payment`).send({ paymentStatus: "paid" });
    expect(paid.status).toBe(409);
    const refunded = await admin.agent.patch(`/api/bookings/${booking.id}/payment`).send({ paymentStatus: "refunded" });
    expect(refunded.body.booking.paymentStatus).toBe("refunded");
  });

  it("is shown the bookings on a day it has just closed", async () => {
    const item = await addItem(admin, { quantity: 2 });
    const member = await registerStudent(ctx, { name: "Ben Thomas" });
    const booking = (await book(member.agent, { itemId: item.id, date: "2027-01-01", slots: ["09:00"] })).body.booking;
    const res = await setDiscount(0, { closedDates: ["2027-01-01"] });
    expect(res.body.affectedBookings).toContainEqual(
      expect.objectContaining({ id: booking.id, date: "2027-01-01", customerName: "Ben Thomas" }),
    );
    // Saving again with the day already closed doesn't list it a second time.
    expect((await setDiscount(0, { closedDates: ["2027-01-01"] })).body.affectedBookings).toEqual([]);
    await setDiscount(0);
  });

  it("lists bookings with filters and records payment at the accounts section", async () => {
    const item = await addItem(admin, { name: "Soldering station", quantity: 4 });
    const member = await registerMember(ctx, "visitor", { name: "Zara Khan" });
    const booking = (await book(member.agent, { itemId: item.id, date: "2026-12-30", slots: ["11:20"] })).body.booking;

    const list = await admin.agent.get(`/api/bookings?state=upcoming&itemId=${item.id}&q=zara`);
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, pageSize: 50 });
    expect(list.body.bookings[0].id).toBe(booking.id);
    expect((await admin.agent.get(`/api/bookings?from=2026-12-31&itemId=${item.id}`)).body.total).toBe(0);

    const paid = await admin.agent
      .patch(`/api/bookings/${booking.id}/payment`)
      .send({ paymentStatus: "paid", paymentReference: "RCPT-991" });
    expect(paid.body.booking).toMatchObject({ paymentStatus: "paid", paymentReference: "RCPT-991" });
    expect((await member.agent.get("/api/bookings/mine")).body.bookings[0].paymentStatus).toBe("paid");
    expect(
      (await member.agent.patch(`/api/bookings/${booking.id}/payment`).send({ paymentStatus: "paid" })).status,
    ).toBe(403);
  });

  it("is told which upcoming slots no longer fit after cutting capacity", async () => {
    const item = await addItem(admin, { quantity: 2 });
    const [a, b] = await Promise.all([registerStudent(ctx), registerStudent(ctx)]);
    await book(a.agent, { itemId: item.id, date: "2026-12-31", slots: ["08:00"] });
    await book(b.agent, { itemId: item.id, date: "2026-12-31", slots: ["08:00"] });

    const res = await admin.agent.patch(`/api/inventory/${item.id}`).send({ unitsOutOfService: 1 });
    expect(res.status).toBe(200);
    expect(res.body.overbookedSlots).toEqual([
      expect.objectContaining({ startsAt: at("2026-12-31T08:00:00").toISOString(), booked: 2, capacity: 1 }),
    ]);
    // Nobody new gets in, and the existing bookings are left for the admin to sort out.
    const c = await registerStudent(ctx);
    expect((await book(c.agent, { itemId: item.id, date: "2026-12-31", slots: ["08:00"] })).status).toBe(409);
  });
});
