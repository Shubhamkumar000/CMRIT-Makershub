import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, validBooking } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let studentToken: string;
let otherToken: string;
let adminToken: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  studentToken = (await registerStudent(ctx)).token;
  otherToken = (await registerStudent(ctx)).token;
  adminToken = (await loginAdmin(ctx)).token;
});
afterAll(async () => {
  await ctx.close();
});

describe("POST /api/bookings", () => {
  it("creates a booking for a student", async () => {
    const res = await ctx.api
      .post("/api/bookings")
      .set(bearer(studentToken))
      .send(validBooking({ name: "  Asha  " }));
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Booking created successfully");
    expect(res.body.booking).toMatchObject({
      invoiceNumber: expect.stringMatching(/^INV-[0-9A-Z]+$/),
      serviceName: "3D Printing",
      fee: 150,
      date: "25 December 2026",
      status: "confirmed",
      paymentStatus: "pending",
    });
    expect(Object.keys(res.body.booking).sort()).toEqual(
      ["createdAt", "date", "fee", "id", "invoiceNumber", "paymentStatus", "serviceName", "status"].sort(),
    );
    const stored = await ctx.db.collection("bookings").findOne({ invoiceNumber: res.body.booking.invoiceNumber });
    expect(stored!.name).toBe("Asha");
  });

  it("stores USN and branch only for CMRIT students", async () => {
    const external = await ctx.api
      .post("/api/bookings")
      .set(bearer(studentToken))
      .send(validBooking({ isCmritStudent: false, usn: "1CR22CS001", branch: "CSE" }));
    const cmrit = await ctx.api
      .post("/api/bookings")
      .set(bearer(studentToken))
      .send(validBooking({ isCmritStudent: true, usn: "1CR22CS001", branch: "CSE" }));
    const externalDoc = await ctx.db
      .collection("bookings")
      .findOne({ invoiceNumber: external.body.booking.invoiceNumber });
    const cmritDoc = await ctx.db.collection("bookings").findOne({ invoiceNumber: cmrit.body.booking.invoiceNumber });
    expect(externalDoc!.usn).toBeUndefined();
    expect(cmritDoc).toMatchObject({ isCmritStudent: true, usn: "1CR22CS001", branch: "CSE" });
  });

  it("requires a student or MSME user", async () => {
    expect((await ctx.api.post("/api/bookings").send(validBooking())).status).toBe(401);
    const asAdmin = await ctx.api.post("/api/bookings").set(bearer(adminToken)).send(validBooking());
    expect(asAdmin.status).toBe(403);
    expect(asAdmin.body.message).toBe("Student/MSME access required");
  });

  it.each([
    [{ phone: "12345" }, "Phone must be 10 digits"],
    [{ email: "nope" }, "Valid email is required"],
    [{ fee: "abc" }, "Fee must be a number"],
    [{ isCmritStudent: "maybe" }, "CMRIT student status is required"],
  ])("rejects invalid input %#", async (override, message) => {
    const res = await ctx.api.post("/api/bookings").set(bearer(studentToken)).send(validBooking(override));
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe(message);
  });
});

describe("GET /api/bookings/my-bookings", () => {
  it("returns only the user's bookings, newest first, with summary fields", async () => {
    await ctx.api
      .post("/api/bookings")
      .set(bearer(otherToken))
      .send(validBooking({ serviceName: "Laser Cutting" }));
    const res = await ctx.api.get("/api/bookings/my-bookings").set(bearer(otherToken));
    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(1);
    expect(res.body.bookings[0].serviceName).toBe("Laser Cutting");
    expect(res.body.bookings[0].phone).toBeUndefined();
    expect(res.body.bookings[0]).toHaveProperty("invoiceNumber");
  });
});

describe("admin booking management", () => {
  it("lists all bookings with the user populated (admin only)", async () => {
    const asStudent = await ctx.api.get("/api/bookings").set(bearer(studentToken));
    expect(asStudent.status).toBe(403);
    expect(asStudent.body.message).toBe("Admin access required");

    const res = await ctx.api.get("/api/bookings").set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.bookings.length).toBeGreaterThanOrEqual(3);
    expect(res.body.bookings[0].userId).toMatchObject({ name: expect.any(String), email: expect.any(String) });
  });

  it("updates status and payment status", async () => {
    const created = await ctx.api.post("/api/bookings").set(bearer(studentToken)).send(validBooking());
    const id = created.body.booking.id;

    const asStudent = await ctx.api
      .patch(`/api/bookings/${id}/status`)
      .set(bearer(studentToken))
      .send({ status: "completed" });
    expect(asStudent.status).toBe(403);

    const res = await ctx.api
      .patch(`/api/bookings/${id}/status`)
      .set(bearer(adminToken))
      .send({ status: "completed", paymentStatus: "paid" });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Booking updated successfully");
    expect(res.body.booking).toMatchObject({ status: "completed", paymentStatus: "paid" });
    expect(res.body.booking.userId).toMatchObject({ email: expect.any(String) });

    const missing = await ctx.api
      .patch(`/api/bookings/${newObjectId()}/status`)
      .set(bearer(adminToken))
      .send({ status: "completed" });
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe("Booking not found");
  });
});
