import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import { addItem, loginAdmin, newObjectId, registerStudent, validItem } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let admin: Awaited<ReturnType<typeof loginAdmin>>;
let student: Awaited<ReturnType<typeof registerStudent>>;

beforeAll(async () => {
  setClockForTests(new Date("2026-12-28T07:00:00+05:30"));
  ctx = await setupTestApp();
  admin = await loginAdmin(ctx);
  student = await registerStudent(ctx);
});
afterAll(async () => {
  setClockForTests(null);
  await ctx.close();
});

describe("managing the catalogue", () => {
  it("adds items with defaults and capacity", async () => {
    const res = await admin.agent
      .post("/api/inventory")
      .send({ name: "Office chair", category: "Furniture", quantity: "40" });
    expect(res.status).toBe(201);
    expect(res.body.item).toMatchObject({
      name: "Office chair",
      category: "Furniture",
      quantity: 40,
      unitsOutOfService: 0,
      capacity: 40,
      bookable: false,
      pricePerHour: null,
      reportable: true,
      status: "active",
      parentId: null,
      freeNow: null,
    });
  });

  it("is admin only and validates input", async () => {
    expect((await student.agent.post("/api/inventory").send(validItem())).status).toBe(403);
    expect((await ctx.api.post("/api/inventory").send(validItem())).status).toBe(401);

    const noPrice = await admin.agent.post("/api/inventory").send(validItem({ pricePerHour: null }));
    expect(noPrice.status).toBe(400);
    expect(noPrice.body.message).toBe("Set a price per hour for a bookable item (0 for free)");

    const tooBroken = await admin.agent
      .patch(`/api/inventory/${(await addItem(admin)).id}`)
      .send({ unitsOutOfService: 5 });
    expect(tooBroken.status).toBe(400);
    expect(tooBroken.body.message).toBe("Units out of service cannot be more than the quantity");
  });

  it("adds stock: more units show up as more capacity everywhere", async () => {
    const item = await addItem(admin, { name: "Laptop", category: "Computers", quantity: 10 });
    const res = await admin.agent.patch(`/api/inventory/${item.id}`).send({ quantity: 15 });
    expect(res.body.item).toMatchObject({ quantity: 15, capacity: 15 });
    expect(res.body.overbookedSlots).toEqual([]);
    const day = await ctx.api.get(`/api/bookings/availability?itemId=${item.id}&date=2026-12-29`);
    expect(day.body.availability.slots[0].capacity).toBe(15);
  });

  it("nests items inside rooms, without cycles", async () => {
    const room = await addItem(admin, { name: "Seminar Room A", category: "Rooms", quantity: 1 });
    const projector = await addItem(admin, {
      name: "Projector",
      category: "AV",
      quantity: 1,
      bookable: false,
      pricePerHour: null,
      parentId: room.id,
    });
    const listed = await ctx.api.get("/api/inventory?q=projector");
    expect(listed.body.items[0]).toMatchObject({ parentId: room.id, parentName: "Seminar Room A" });

    const cycle = await admin.agent.patch(`/api/inventory/${room.id}`).send({ parentId: projector.id });
    expect(cycle.status).toBe(400);
    expect(cycle.body.message).toBe("An item cannot sit inside itself");
    const missing = await admin.agent.patch(`/api/inventory/${room.id}`).send({ parentId: newObjectId() });
    expect(missing.body.message).toBe("The parent item does not exist");
  });
});

describe("listing", () => {
  it("filters bookable and reportable items, and hides archived ones from the public", async () => {
    const archived = await addItem(admin, { name: "Old CNC", category: "Machines" });
    await admin.agent.patch(`/api/inventory/${archived.id}`).send({ status: "archived" });
    const fixture = await addItem(admin, {
      name: "Wi-Fi",
      category: "Facilities",
      quantity: 1,
      bookable: false,
      pricePerHour: null,
    });
    const hidden = await addItem(admin, { name: "Store room key", category: "Facilities", reportable: false });

    const bookable = (await ctx.api.get("/api/inventory?bookable=true")).body.items.map((i: { id: string }) => i.id);
    expect(bookable).not.toContain(fixture.id);
    expect(bookable).not.toContain(archived.id);

    const reportable = (await ctx.api.get("/api/inventory?reportable=true")).body.items.map(
      (i: { id: string }) => i.id,
    );
    expect(reportable).toContain(fixture.id);
    expect(reportable).not.toContain(hidden.id);

    expect((await ctx.api.get(`/api/inventory/${archived.id}`)).status).toBe(404);
    const forAdmin = await admin.agent.get("/api/inventory?includeArchived=true");
    expect(forAdmin.body.items.map((i: { id: string }) => i.id)).toContain(archived.id);
    // Only the admin can ask for archived items.
    const forPublic = await ctx.api.get("/api/inventory?includeArchived=true");
    expect(forPublic.body.items.map((i: { id: string }) => i.id)).not.toContain(archived.id);
  });

  it("offers the admin the categories in use", async () => {
    const res = await admin.agent.get("/api/inventory/categories");
    expect(res.body.categories).toEqual(expect.arrayContaining(["Computers", "Furniture", "Machines", "Rooms"]));
    expect((await student.agent.get("/api/inventory/categories")).status).toBe(403);
  });
});

describe("deleting", () => {
  it("deletes unused items and asks to archive items with history", async () => {
    const unused = await addItem(admin, { name: "Spare stool" });
    expect((await admin.agent.delete(`/api/inventory/${unused.id}`)).status).toBe(200);
    expect((await admin.agent.delete(`/api/inventory/${unused.id}`)).status).toBe(404);

    const used = await addItem(admin, { name: "Bench drill" });
    await student.agent
      .post("/api/tickets")
      .send({ itemId: used.id, title: "Chuck loose", description: "The chuck wobbles badly when running" });
    const refused = await admin.agent.delete(`/api/inventory/${used.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toMatch(/Archive it instead/);
  });
});
