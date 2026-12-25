import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, newObjectId, registerStudent, validMsme } from "../../test/fixtures.js";
import { setupTestApp, type TestContext, type Agent } from "../../test/harness.js";

let ctx: TestContext;
let adminAgent: Agent;
let owner: Awaited<ReturnType<typeof registerStudent>>;
let outsider: Awaited<ReturnType<typeof registerStudent>>;
let msmeId: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  adminAgent = (await loginAdmin(ctx)).agent;
  owner = await registerStudent(ctx);
  outsider = await registerStudent(ctx);
});
afterAll(async () => {
  await ctx.close();
});

describe("MSME onboarding", () => {
  it("validates input", async () => {
    const res = await outsider.agent.post("/api/msme").send(validMsme({ businessName: " " }));
    expect(res.status).toBe(400);
    expect(res.body.errors[0].msg).toBe("Business / Startup name is required");
    const badType = await outsider.agent.post("/api/msme").send(validMsme({ businessType: "Corp" }));
    expect(badType.body.errors[0].msg).toBe("Invalid business type");
    expect((await ctx.api.post("/api/msme").send(validMsme())).status).toBe(401);
  });

  it("onboards an MSME, adds the MSME role and opens initial support requests", async () => {
    const res = await owner.agent
      .post("/api/msme")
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

    // The owner stays a student and also gains the MSME role.
    const profile = await owner.agent.get("/api/users/me");
    expect(profile.body.user).toMatchObject({ accountType: "student", roles: ["msme"] });

    const requests = await owner.agent.get(`/api/msme/${msmeId}/support`);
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
    const res = await owner.agent.post("/api/msme").send(validMsme());
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("You have already connected an MSME to this account.");
  });
});

describe("reading MSMEs", () => {
  it("lists all MSMEs for admins only", async () => {
    expect((await owner.agent.get("/api/msme")).status).toBe(403);
    const res = await adminAgent.get("/api/msme");
    expect(res.status).toBe(200);
    expect(res.body.msmes[0].userId).toMatchObject({ email: owner.user.email });
  });

  it("returns the caller's own profile", async () => {
    expect((await owner.agent.get("/api/msme/my-profile")).body.msme._id).toBe(msmeId);
    const none = await outsider.agent.get("/api/msme/my-profile");
    expect(none.status).toBe(404);
    expect(none.body.message).toBe("MSME profile not found for this account.");
  });

  it("shows details to the owner and admins only", async () => {
    expect((await owner.agent.get(`/api/msme/${msmeId}`)).status).toBe(200);
    expect((await adminAgent.get(`/api/msme/${msmeId}`)).status).toBe(200);
    const denied = await outsider.agent.get(`/api/msme/${msmeId}`);
    expect(denied.status).toBe(403);
    expect(denied.body.message).toBe("Access denied.");
    expect((await adminAgent.get(`/api/msme/${newObjectId()}`)).status).toBe(404);
  });
});

describe("PUT /api/msme/:id", () => {
  it("lets the owner edit details but never the status or owner", async () => {
    const statusOnly = await owner.agent.put(`/api/msme/${msmeId}`).send({ status: "Active" });
    expect(statusOnly.status).toBe(400);

    const res = await owner.agent
      .put(`/api/msme/${msmeId}`)
      .send({ businessName: "Rao Robotics Pvt", status: "Active", userId: newObjectId() });
    expect(res.status).toBe(200);
    expect(res.body.msme).toMatchObject({
      businessName: "Rao Robotics Pvt",
      status: "Under Review",
      userId: owner.user.id,
    });
  });

  it("lets admins change the status, with validation", async () => {
    const res = await adminAgent.put(`/api/msme/${msmeId}`).send({ status: "Active" });
    expect(res.status).toBe(200);
    expect(res.body.msme.status).toBe("Active");
    expect((await adminAgent.put(`/api/msme/${msmeId}`).send({ status: "Hacked" })).status).toBe(400);
    expect((await outsider.agent.put(`/api/msme/${msmeId}`).send({ businessName: "X" })).status).toBe(403);
  });
});

describe("support requests", () => {
  let requestId: string;

  it("lets the owner open a request", async () => {
    const body = { category: "Prototyping", description: "Need a PCB", expectedTimeline: "2 weeks", priority: "high" };
    expect((await outsider.agent.post(`/api/msme/${msmeId}/support`).send(body)).status).toBe(403);
    const invalid = await owner.agent.post(`/api/msme/${msmeId}/support`).send({ ...body, priority: "asap" });
    expect(invalid.body.errors[0].msg).toBe("Invalid priority");

    const res = await owner.agent.post(`/api/msme/${msmeId}/support`).send(body);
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
    const res = await owner.agent.get(`/api/msme/support/${requestId}`);
    expect(res.status).toBe(200);
    expect(res.body.request.msmeId.userId).toMatchObject({ email: owner.user.email });
    expect((await outsider.agent.get(`/api/msme/support/${requestId}`)).status).toBe(403);
    expect((await outsider.agent.get(`/api/msme/${msmeId}/support`)).status).toBe(403);
  });

  it("lets admins progress a request and records the timeline", async () => {
    expect((await owner.agent.put(`/api/msme/support/${requestId}`).send({ status: "Completed" })).status).toBe(403);
    const res = await adminAgent
      .put(`/api/msme/support/${requestId}`)
      .send({ status: "Completed", assignedTo: "Mentor A", adminNotes: "Done" });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Support request updated successfully");
    expect(res.body.request).toMatchObject({ status: "Completed", assignedTo: "Mentor A", adminNotes: "Done" });
    expect(res.body.request.completedAt).toEqual(expect.any(String));
    expect(res.body.request.updates.at(-1).note).toBe("Request status updated from Requested to Completed.");
    expect((await adminAgent.put(`/api/msme/support/${newObjectId()}`).send({})).status).toBe(404);
  });
});
