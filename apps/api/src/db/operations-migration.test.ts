import { ObjectId } from "mongodb";
import { afterAll, beforeAll, expect, it } from "vitest";
import { loginAdmin, registerStudent } from "../test/fixtures.js";
import { setupTestApp, type TestContext } from "../test/harness.js";
import { migrateOperations } from "./operations-migration.js";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

const quiet = { log: () => {} };

it("converts data written by the previous version, and can be run again safely", async () => {
  const admin = await loginAdmin(ctx);
  const student = await registerStudent(ctx, { name: "Old Student" });
  const studentId = new ObjectId(student.user.id);
  const adminId = new ObjectId(admin.user.id);
  const ticketId = new ObjectId();
  const created = new Date("2026-06-01T10:00:00Z");

  // The shapes the Phase 2 API wrote.
  await ctx.db.collection("inventories").insertMany([
    {
      name: "Ender 3",
      description: "FDM",
      fee: 150,
      cmritFee: 50,
      quantity: 3,
      available: 0,
      category: "3d-printing",
      status: "available",
      createdAt: created,
      updatedAt: created,
    },
    {
      name: "CNC",
      description: "Mill",
      fee: 300.4,
      cmritFee: 120,
      quantity: 2,
      available: 2,
      category: "cnc",
      status: "maintenance",
      createdAt: created,
      updatedAt: created,
    },
  ]);
  await ctx.db.collection("bookings").insertOne({
    invoiceNumber: "INV-OLD1",
    name: "Old Student",
    phone: "9876543210",
    email: student.email,
    userId: studentId,
    serviceName: "Hardware: Ender 3",
    fee: 50,
    date: "01 June 2026",
    status: "completed",
    paymentStatus: "pending",
    isCmritStudent: true,
    usn: "1CR22CS001",
    branch: "Computer Science",
    createdAt: created,
    updatedAt: created,
  });
  await ctx.db.collection("tickets").insertOne({
    _id: ticketId,
    userId: studentId,
    userName: "Old Student",
    userEmail: student.email,
    equipment: "Laser Cutter",
    title: "Laser not firing",
    description: "Tube does not ignite",
    status: "in-progress",
    assignedTo: "Ravi",
    priority: "medium",
    createdAt: created,
    updatedAt: created,
  });
  await ctx.db.collection("notifications").insertMany([
    {
      userId: adminId,
      message: 'New ticket: "Laser not firing"',
      ticketId,
      read: false,
      type: "ticket_created",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      userId: studentId,
      message: "Your ticket is resolved",
      ticketId,
      read: true,
      type: "ticket_resolved",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]);

  const dryRun = await migrateOperations(ctx.db, { apply: false, ...quiet });
  expect(dryRun).toEqual({ items: 2, bookings: 1, tickets: 1, notifications: 2 });
  expect(await ctx.db.collection("inventories").findOne({ name: "Ender 3" })).toHaveProperty("fee", 150);

  await migrateOperations(ctx.db, { apply: true, ...quiet });
  expect(await migrateOperations(ctx.db, { apply: true, ...quiet })).toEqual({
    items: 0,
    bookings: 0,
    tickets: 0,
    notifications: 0,
  });

  // Inventory: the drained `available` count is gone; maintenance became units out of service.
  const items = (await admin.agent.get("/api/inventory?includeArchived=true")).body.items;
  expect(items.find((i: { name: string }) => i.name === "Ender 3")).toMatchObject({
    category: "3D printing",
    quantity: 3,
    capacity: 3,
    bookable: true,
    pricePerHour: 150,
    status: "active",
  });
  expect(items.find((i: { name: string }) => i.name === "CNC")).toMatchObject({
    category: "CNC",
    unitsOutOfService: 2,
    capacity: 0,
    pricePerHour: 300,
  });
  expect(await ctx.db.collection("inventories").findOne({ name: "Ender 3" })).not.toHaveProperty("available");

  // Bookings: kept as history.
  const [booking] = (await student.agent.get("/api/bookings/mine")).body.bookings;
  expect(booking).toMatchObject({
    invoiceNumber: "INV-OLD1",
    legacy: true,
    state: "completed",
    canCancel: false,
    date: null,
    item: { name: "Ender 3" },
    price: { total: 50 },
    customer: { name: "Old Student", accountType: "student", usn: "1CR22CS001", department: "Computer Science" },
  });

  // Tickets: numbered, readable by the reporter, and the next ticket continues the numbering.
  const ticket = (await student.agent.get(`/api/tickets/${ticketId}`)).body.ticket;
  expect(ticket).toMatchObject({
    reference: "TKT-00001",
    status: "in-progress",
    priority: null,
    assignedTo: "Ravi",
    item: { id: null, name: "Laser Cutter" },
    reporter: { name: "Old Student" },
  });
  const next = await student.agent
    .post("/api/tickets")
    .send({ location: "Lab", title: "Fan noise", description: "Ceiling fan rattles loudly" });
  expect(next.body.ticket.reference).toBe("TKT-00002");

  // Notifications: titled, linked to the right page for each account, expiring.
  const adminNotes = (await admin.agent.get("/api/notifications")).body.notifications;
  expect(adminNotes.find((n: { title: string }) => n.title.startsWith("New ticket: "))).toMatchObject({
    link: `/admin/tickets/${ticketId}`,
    type: "ticket_created",
    read: false,
  });
  const studentNotes = (await student.agent.get("/api/notifications")).body.notifications;
  expect(studentNotes[0]).toMatchObject({
    title: "Your ticket is resolved",
    link: `/tickets/${ticketId}`,
    type: "ticket_status_changed",
    read: true,
  });
});
