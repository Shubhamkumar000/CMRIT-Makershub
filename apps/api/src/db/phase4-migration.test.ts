import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../test/harness.js";
import { migratePhase4 } from "./phase4-migration.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("marks spaces as rooms, types equipment and tickets, and is safe to run again", async () => {
  await ctx.db.collection("inventories").insertMany([
    { name: "Seminar Room A", category: "Rooms", quantity: 1, status: "active" },
    { name: "Epson projector", category: "AV", quantity: 1, status: "active" },
    { name: "Prusa i3", category: "3D printers", quantity: 2, status: "active" },
  ]);
  await ctx.db.collection("tickets").insertOne({
    reference: "TKT-00001",
    title: "AC not cooling",
    description: "The air conditioner blows warm air",
    item: { name: "Board room AC", category: "HVAC" },
  });

  const dry = await migratePhase4(ctx.db, { apply: false, log: () => undefined });
  expect(dry).toMatchObject({ rooms: 1, equipmentTyped: 2, tickets: 1 });
  expect(await ctx.db.collection("inventories").findOne({ name: "Seminar Room A" })).not.toHaveProperty("kind");

  await migratePhase4(ctx.db, { apply: true, log: () => undefined });
  expect(await ctx.db.collection("inventories").findOne({ name: "Seminar Room A" })).toMatchObject({
    kind: "room",
    seats: null,
  });
  expect(await ctx.db.collection("inventories").findOne({ name: "Epson projector" })).toMatchObject({
    kind: "equipment",
    equipmentType: "PROJECTOR",
  });
  expect(await ctx.db.collection("inventories").findOne({ name: "Prusa i3" })).toMatchObject({
    equipmentType: "MACHINE",
  });
  expect(await ctx.db.collection("tickets").findOne({ reference: "TKT-00001" })).toMatchObject({
    faultType: "HVAC",
    severity: "major",
  });

  expect(await migratePhase4(ctx.db, { apply: true, log: () => undefined })).toMatchObject({
    rooms: 0,
    equipmentTyped: 0,
    tickets: 0,
  });
});
