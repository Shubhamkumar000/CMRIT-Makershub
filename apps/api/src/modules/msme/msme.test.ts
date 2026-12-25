import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, validMsme } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let adminToken: string;
let owner: Awaited<ReturnType<typeof registerStudent>>;
let outsider: Awaited<ReturnType<typeof registerStudent>>;
let msmeId: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  adminToken = (await loginAdmin(ctx)).token;
  owner = await registerStudent(ctx);
  outsider = await registerStudent(ctx);
});
afterAll(async () => {
  await ctx.close();
});

describe("MSME onboarding", () => {
  it("validates input", async () => {
    const res = await ctx.api
      .post("/api/msme")
      .set(bearer(outsider.token))
      .send(validMsme({ businessName: " " }));
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe("Business / Startup name is required");
    const badType = await ctx.api
      .post("/api/msme")
      .set(bearer(outsider.token))
      .send(validMsme({ businessType: "Corp" }));
    expect(badType.body.errors[0].msg).toBe("Invalid business type");
    expect((await ctx.api.post("/api/msme").send(validMsme())).status).toBe(401);
  });

  it("onboards an MSME, upgrades the user role and opens initial support requests", async () => {
    const res = await ctx.api
      .post("/api/msme")
      .set(bearer(owner.token))
      .send(validMsme({ supportRequired: ["Funding", "Mentorship"], supportDescription: "Need help" }));
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("MSME connected successfully");
    expect(res.body.msme).toMatchObject({
      businessName: "Rao Robotics",
      status: "Under Review",
      referenceId: expect.stringMatching(/^CMRIT-MSME-[0-9A-Z]+$/),
      supportRequired: ["Funding", "Mentorship"],
    });
    msmeId = res.body.msme._id;

    const profile = await ctx.api.get("/api/auth/profile").set(bearer(owner.token));
    expect(profile.body.user.role).toBe("msme");

    const requests = await ctx.api.get(`/api/msme/${msmeId}/support`).set(bearer(owner.token));
    expect(requests.body.requests.map((r: { category: string }) => r.category).sort()).toEqual([
      "Funding",
      "Mentorship",
    ]);
    expect(requests.body.requests[0]).toMatchObject({
      status: "Requested",
      description: "Need help",
      expectedTimeline: "Under Review",
    });
  });

  it("allows only one MSME per account", async () => {
    const res = await ctx.api.post("/api/msme").set(bearer(owner.token)).send(validMsme());
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("You have already connected an MSME to this account.");
  });
});

describe("reading MSMEs", () => {
  it("lists all MSMEs for admins only", async () => {
    expect((await ctx.api.get("/api/msme").set(bearer(owner.token))).status).toBe(403);
    const res = await ctx.api.get("/api/msme").set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.msmes[0].userId).toMatchObject({ email: owner.user.email });
  });

  it("returns the caller's own profile", async () => {
    expect((await ctx.api.get("/api/msme/my-profile").set(bearer(owner.token))).body.msme._id).toBe(msmeId);
    const none = await ctx.api.get("/api/msme/my-profile").set(bearer(outsider.token));
    expect(none.status).toBe(404);
    expect(none.body.message).toBe("MSME profile not found for this account.");
  });

  it("shows details to the owner and admins only", async () => {
    expect((await ctx.api.get(`/api/msme/${msmeId}`).set(bearer(owner.token))).status).toBe(200);
    expect((await ctx.api.get(`/api/msme/${msmeId}`).set(bearer(adminToken))).status).toBe(200);
    const denied = await ctx.api.get(`/api/msme/${msmeId}`).set(bearer(outsider.token));
    expect(denied.status).toBe(403);
    expect(denied.body.message).toBe("Access denied.");
    expect((await ctx.api.get(`/api/msme/${newObjectId()}`).set(bearer(adminToken))).status).toBe(404);
  });
});

describe("PUT /api/msme/:id", () => {
  it("lets the owner edit details but never the status or owner", async () => {
    const statusOnly = await ctx.api.put(`/api/msme/${msmeId}`).set(bearer(owner.token)).send({ status: "Active" });
    expect(statusOnly.status).toBe(400);

    const res = await ctx.api
      .put(`/api/msme/${msmeId}`)
      .set(bearer(owner.token))
      .send({ businessName: "Rao Robotics Pvt", status: "Active", userId: newObjectId() });
    expect(res.status).toBe(200);
    expect(res.body.msme).toMatchObject({
      businessName: "Rao Robotics Pvt",
      status: "Under Review",
      userId: owner.user.id,
    });
  });

  it("lets admins change the status, with validation", async () => {
    const res = await ctx.api.put(`/api/msme/${msmeId}`).set(bearer(adminToken)).send({ status: "Active" });
    expect(res.status).toBe(200);
    expect(res.body.msme.status).toBe("Active");
    expect((await ctx.api.put(`/api/msme/${msmeId}`).set(bearer(adminToken)).send({ status: "Hacked" })).status).toBe(
      400,
    );
    expect(
      (await ctx.api.put(`/api/msme/${msmeId}`).set(bearer(outsider.token)).send({ businessName: "X" })).status,
    ).toBe(403);
  });
});

describe("support requests", () => {
  let requestId: string;

  it("lets the owner open a request", async () => {
    const body = { category: "Prototyping", description: "Need a PCB", expectedTimeline: "2 weeks", priority: "high" };
    expect((await ctx.api.post(`/api/msme/${msmeId}/support`).set(bearer(outsider.token)).send(body)).status).toBe(403);
    const invalid = await ctx.api
      .post(`/api/msme/${msmeId}/support`)
      .set(bearer(owner.token))
      .send({ ...body, priority: "asap" });
    expect(invalid.body.errors[0].msg).toBe("Invalid priority");

    const res = await ctx.api.post(`/api/msme/${msmeId}/support`).set(bearer(owner.token)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Support request created successfully");
    expect(res.body.request).toMatchObject({ category: "Prototyping", status: "Requested", priority: "high" });
    expect(res.body.request.updates[0]).toMatchObject({
      status: "Requested",
      note: "New support request submitted for Prototyping.",
    });
    requestId = res.body.request._id;
  });

  it("shows a request to its owner and admins only", async () => {
    const res = await ctx.api.get(`/api/msme/support/${requestId}`).set(bearer(owner.token));
    expect(res.status).toBe(200);
    expect(res.body.request.msmeId.userId).toMatchObject({ email: owner.user.email });
    expect((await ctx.api.get(`/api/msme/support/${requestId}`).set(bearer(outsider.token))).status).toBe(403);
    expect((await ctx.api.get(`/api/msme/${msmeId}/support`).set(bearer(outsider.token))).status).toBe(403);
  });

  it("lets admins progress a request and records the timeline", async () => {
    expect(
      (await ctx.api.put(`/api/msme/support/${requestId}`).set(bearer(owner.token)).send({ status: "Completed" }))
        .status,
    ).toBe(403);
    const res = await ctx.api
      .put(`/api/msme/support/${requestId}`)
      .set(bearer(adminToken))
      .send({ status: "Completed", assignedTo: "Mentor A", adminNotes: "Done" });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Support request updated successfully");
    expect(res.body.request).toMatchObject({ status: "Completed", assignedTo: "Mentor A", adminNotes: "Done" });
    expect(res.body.request.completedAt).toEqual(expect.any(String));
    expect(res.body.request.updates.at(-1).note).toBe("Request status updated from Requested to Completed.");
    expect((await ctx.api.put(`/api/msme/support/${newObjectId()}`).set(bearer(adminToken)).send({})).status).toBe(404);
  });
});
