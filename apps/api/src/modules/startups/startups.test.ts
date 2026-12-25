import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, startupFormData } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let adminToken: string;
let adminName: string;
let applicant: Awaited<ReturnType<typeof registerStudent>>;

beforeAll(async () => {
  ctx = await setupTestApp();
  const admin = await loginAdmin(ctx);
  adminToken = admin.token;
  adminName = admin.user.name;
  applicant = await registerStudent(ctx);
});
afterAll(async () => {
  await ctx.close();
});

const submit = (token?: string, body: Record<string, unknown> = {}) => {
  const req = ctx.api.post("/api/startups");
  if (token) req.set(bearer(token));
  return req.send({ applicantType: "student", ventureStage: "startup", formData: startupFormData(), ...body });
};

describe("submitting an application", () => {
  it("accepts anonymous applications and pre-fills the public profile", async () => {
    const res = await submit();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      message: "Application submitted successfully",
      applicationId: expect.stringMatching(/^CMRIT-STARTUP-\d{4}-\d{5}$/),
      status: "Submitted",
    });
    const stored = await ctx.db.collection("startupapplications").findOne({ applicationId: res.body.applicationId });
    expect(stored!.user).toBeUndefined();
    expect(stored!.publicProfile).toMatchObject({
      startupName: "Rao Robotics",
      founder: "Asha Rao",
      sector: "Robots for small warehouses",
      shortDescription: "Affordable robots.",
      currentStage: "MVP",
    });
    expect(stored!.reviewHistory[0]).toMatchObject({ status: "Submitted", changedBy: "Asha Rao" });
  });

  it("links the application to a logged-in applicant", async () => {
    expect((await ctx.api.get("/api/startups/my-application").set(bearer(applicant.token))).body).toEqual({
      application: null,
    });
    const res = await submit(applicant.token, {
      ventureStage: "idea",
      formData: { personalInfo: { name: "Asha" }, ideaBasics: { title: "Idea X" } },
    });
    expect(res.body.applicationId).toMatch(/^CMRIT-IDEA-/);
    const mine = await ctx.api.get("/api/startups/my-application").set(bearer(applicant.token));
    expect(mine.body.application).toMatchObject({ applicationId: res.body.applicationId, ventureStage: "idea" });
    expect(mine.body.application.publicProfile).toMatchObject({ startupName: "Idea X", currentStage: "Idea" });
    expect((await ctx.api.get("/api/startups/my-application")).status).toBe(401);
  });

  it("validates the applicant type, stage and form data", async () => {
    expect((await submit(undefined, { applicantType: "alien" })).body.errors[0].msg).toBe("Invalid applicant type");
    expect((await submit(undefined, { ventureStage: "scaleup" })).body.errors[0].msg).toBe("Invalid venture stage");
    const noForm = await ctx.api.post("/api/startups").send({ applicantType: "student", ventureStage: "idea" });
    expect(noForm.status).toBe(400);
    expect(noForm.body.errors[0].msg).toBe("Application form data is required");
  });
});

describe("admin review", () => {
  let id: string;

  beforeAll(async () => {
    await submit(undefined, { applicantType: "faculty" });
    const list = await ctx.api.get("/api/startups/admin").set(bearer(adminToken));
    id = list.body.applications[0]._id;
  });

  it("lists applications with filters and search (admin only)", async () => {
    expect((await ctx.api.get("/api/startups/admin").set(bearer(applicant.token))).status).toBe(403);
    const faculty = await ctx.api
      .get("/api/startups/admin")
      .query({ applicantType: "faculty" })
      .set(bearer(adminToken));
    expect(faculty.body.applications).toHaveLength(1);
    const ideas = await ctx.api.get("/api/startups/admin").query({ ventureStage: "idea" }).set(bearer(adminToken));
    expect(ideas.body.applications).toHaveLength(1);
    const search = await ctx.api.get("/api/startups/admin").query({ search: "rao robo" }).set(bearer(adminToken));
    expect(search.body.applications.length).toBeGreaterThanOrEqual(2);
    const literal = await ctx.api.get("/api/startups/admin").query({ search: "(a+)+$" }).set(bearer(adminToken));
    expect(literal.status).toBe(200);
    const unknownStatus = await ctx.api.get("/api/startups/admin").query({ status: "Unicorn" }).set(bearer(adminToken));
    expect(unknownStatus.body.applications).toEqual([]);
  });

  it("shows full details", async () => {
    const res = await ctx.api.get(`/api/startups/admin/${id}`).set(bearer(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.application.formData).toBeDefined();
    expect((await ctx.api.get(`/api/startups/admin/${newObjectId()}`).set(bearer(adminToken))).status).toBe(404);
  });

  it("changes status and records who did it", async () => {
    const res = await ctx.api
      .put(`/api/startups/admin/${id}/status`)
      .set(bearer(adminToken))
      .send({ status: "Shortlisted" });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Application status updated successfully");
    expect(res.body.application.status).toBe("Shortlisted");
    expect(res.body.application.reviewHistory.at(-1)).toMatchObject({
      status: "Shortlisted",
      note: "Status updated to Shortlisted.",
      changedBy: adminName,
    });
    const invalid = await ctx.api
      .put(`/api/startups/admin/${id}/status`)
      .set(bearer(adminToken))
      .send({ status: "Unicorn" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors[0].msg).toBe("Invalid status");
  });

  it("updates internal notes and assignee", async () => {
    const res = await ctx.api
      .put(`/api/startups/admin/${id}/notes`)
      .set(bearer(adminToken))
      .send({ adminNotes: "Strong team", assignedTo: "Dr. Mehta" });
    expect(res.body.message).toBe("Internal details updated successfully");
    expect(res.body.application).toMatchObject({ adminNotes: "Strong team", assignedTo: "Dr. Mehta" });
  });

  it("publishes to the public directory, merging profile fields", async () => {
    const res = await ctx.api
      .put(`/api/startups/admin/${id}/publish`)
      .set(bearer(adminToken))
      .send({ published: true, publishedCategory: "Faculty", publicProfile: { website: "https://rao.example" } });
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Publishing preferences updated successfully");
    expect(res.body.application.publicProfile).toMatchObject({
      website: "https://rao.example",
      startupName: "Rao Robotics",
    });

    const faculty = await ctx.api.get("/api/startups/public/faculty");
    expect(faculty.body.startups).toHaveLength(1);
    expect(faculty.body.startups[0].formData).toBeUndefined();
    expect((await ctx.api.get("/api/startups/public/student")).body.startups).toHaveLength(0);

    const detail = await ctx.api.get(`/api/startups/public/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.startup.adminNotes).toBeUndefined();
  });

  it("keeps unpublished applications private", async () => {
    const other = (await ctx.api.get("/api/startups/admin").set(bearer(adminToken))).body.applications.find(
      (a: { _id: string; published: boolean }) => a._id !== id && !a.published,
    );
    const res = await ctx.api.get(`/api/startups/public/${other._id}`);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Startup not found or not published.");
  });
});
