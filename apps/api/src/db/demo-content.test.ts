import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDemoContent } from "../../scripts/demo-data.js";
import { setupTestApp, type TestContext } from "../test/harness.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => ctx.close());

describe("demo content", () => {
  it("dry run changes nothing", async () => {
    const would = await addDemoContent({ apply: false, log: () => {} });
    expect(would.events).toBe(3);
    expect(would.resources).toBe(4);
    expect(await ctx.db.collection("events").countDocuments()).toBe(0);
  });

  it("adds events, machines, rooms with their equipment and published resources, and nothing the second time", async () => {
    const added = await addDemoContent({ apply: true, log: () => {} });
    expect(added).toMatchObject({ events: 3, resources: 4, roomEquipment: 4 });
    expect(added.inventory).toBeGreaterThan(5);

    const projector = await ctx.db.collection("inventories").findOne({ name: "Projector", location: "Seminar Room A" });
    const room = await ctx.db.collection("inventories").findOne({ name: "Seminar Room A" });
    expect(projector?.parentId?.toString()).toBe(room?._id.toString());
    expect(room).toMatchObject({ kind: "room", seats: 40 });

    const resources = (await ctx.api.get("/api/resources")).body;
    expect(JSON.stringify(resources)).toContain("Udyam registration for MSMEs");
    expect((await ctx.api.get("/api/events")).body.events).toHaveLength(3);

    expect(await addDemoContent({ apply: true, log: () => {} })).toEqual({
      events: 0,
      inventory: 0,
      roomEquipment: 0,
      resources: 0,
    });
  });

  it("never touches what is already there", async () => {
    await ctx.db
      .collection("resources")
      .updateOne({ title: "How to build a pitch deck" }, { $set: { title: "Pitching" } });
    const added = await addDemoContent({ apply: true, log: () => {} });
    expect(added.resources).toBe(1);
    expect(await ctx.db.collection("resources").countDocuments({ title: "Pitching" })).toBe(1);
  });
});
