import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, validInventoryItem } from "../../test/fixtures.js";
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

const addItem = (overrides: Record<string, unknown> = {}) =>
  ctx.api.post("/api/inventory").set(bearer(adminToken)).send(validInventoryItem(overrides));

describe("inventory management", () => {
  it("lets an admin add items with defaults", async () => {
    const res = await addItem();
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Inventory item added successfully");
    expect(res.body.inventory).toMatchObject({
      name: "Creality Ender 3",
      category: "general",
      status: "available",
      image: "",
    });
  });

  it("forbids non-admins and validates input", async () => {
    expect((await ctx.api.post("/api/inventory").set(bearer(studentToken)).send(validInventoryItem())).status).toBe(
      403,
    );
    const badFee = await addItem({ fee: "abc" });
    expect(badFee.status).toBe(400);
    expect(badFee.body.errors[0].msg).toBe("Fee must be a number");
    const negative = await addItem({ quantity: -1 });
    expect(negative.status).toBe(400);
    expect(negative.body.errors[0].msg).toBe("Quantity must be a non-negative integer");
  });

  it("lists items by category then name, and filters by category", async () => {
    await addItem({ name: "Zeta Laser", category: "laser-cutting" });
    await addItem({ name: "Alpha Laser", category: "laser-cutting" });
    const all = await ctx.api.get("/api/inventory");
    expect(all.status).toBe(200);
    const keys = all.body.inventory.map((i: { category: string; name: string }) => `${i.category}|${i.name}`);
    expect(keys).toEqual([...keys].sort());

    const lasers = await ctx.api.get("/api/inventory/category/laser-cutting");
    expect(lasers.body.inventory.map((i: { name: string }) => i.name)).toEqual(["Alpha Laser", "Zeta Laser"]);

    const unknown = await ctx.api.get("/api/inventory/category/time-machines");
    expect(unknown.status).toBe(200);
    expect(unknown.body.inventory).toEqual([]);
  });

  it("updates and deletes items", async () => {
    const id = (await addItem()).body.inventory._id;
    const updated = await ctx.api.put(`/api/inventory/${id}`).set(bearer(adminToken)).send({ fee: 175 });
    expect(updated.status).toBe(200);
    expect(updated.body.message).toBe("Inventory item updated successfully");
    expect(updated.body.inventory.fee).toBe(175);
    expect((await ctx.api.put(`/api/inventory/${newObjectId()}`).set(bearer(adminToken)).send({ fee: 1 })).status).toBe(
      404,
    );

    const deleted = await ctx.api.delete(`/api/inventory/${id}`).set(bearer(adminToken));
    expect(deleted.status).toBe(200);
    expect(deleted.body.message).toBe("Inventory item deleted successfully");
    expect((await ctx.api.delete(`/api/inventory/${id}`).set(bearer(adminToken))).status).toBe(404);
  });
});

describe("POST /api/inventory/:id/book", () => {
  it("requires a logged-in student or MSME user", async () => {
    const id = (await addItem()).body.inventory._id;
    expect((await ctx.api.post(`/api/inventory/${id}/book`)).status).toBe(401);
    expect((await ctx.api.post(`/api/inventory/${id}/book`).set(bearer(adminToken))).status).toBe(403);
  });

  it("never over-books under concurrent requests", async () => {
    const id = (await addItem({ quantity: 2, available: 2 })).body.inventory._id;
    const results = await Promise.all(
      Array.from({ length: 6 }, () => ctx.api.post(`/api/inventory/${id}/book`).set(bearer(studentToken))),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(2);
    expect(results.filter((r) => r.status === 400)).toHaveLength(4);
    const item = (await ctx.api.get("/api/inventory")).body.inventory.find((i: { _id: string }) => i._id === id);
    expect(item.available).toBe(0);
  });

  it("returns the remaining count, and 404 for unknown items", async () => {
    const id = (await addItem({ quantity: 3, available: 3 })).body.inventory._id;
    const res = await ctx.api.post(`/api/inventory/${id}/book`).set(bearer(studentToken));
    expect(res.body).toEqual({ message: "Equipment booked successfully", available: 2 });
    expect((await ctx.api.post(`/api/inventory/${newObjectId()}/book`).set(bearer(studentToken))).status).toBe(404);
  });

  it("refuses items under maintenance", async () => {
    const id = (await addItem({ status: "maintenance" })).body.inventory._id;
    const res = await ctx.api.post(`/api/inventory/${id}/book`).set(bearer(studentToken));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Equipment is not available for booking");
  });
});
