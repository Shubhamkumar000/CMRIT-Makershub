import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, newObjectId, registerStudent, validResource } from "../../test/fixtures.js";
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

const create = (overrides: Record<string, unknown> = {}) =>
  ctx.api.post("/api/resources").set(bearer(adminToken)).send(validResource(overrides));

describe("creating and editing resources", () => {
  it("creates a draft with defaults", async () => {
    const res = await create({ title: "  Seed Fund  " });
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Resource created successfully");
    expect(res.body.resource).toMatchObject({
      title: "Seed Fund",
      status: "Draft",
      featured: false,
      tags: [],
      fileUrl: "",
      views: 0,
      downloads: 0,
    });
  });

  it("validates input and requires an admin", async () => {
    expect((await ctx.api.post("/api/resources").set(bearer(studentToken)).send(validResource())).status).toBe(403);
    const noTitle = await create({ title: "" });
    expect(noTitle.status).toBe(400);
    expect(noTitle.body.errors[0].msg).toBe("Title is required");
    const badCategory = await create({ category: "Memes" });
    expect(badCategory.body.errors[0].msg).toBe("Invalid category");
  });

  it("replaces every field on update, resetting omitted optional fields", async () => {
    const id = (await create({ author: "MSME Cell", tags: ["msme"] })).body.resource._id;
    const res = await ctx.api
      .put(`/api/resources/${id}`)
      .set(bearer(adminToken))
      .send(validResource({ title: "Renamed" }));
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Resource updated successfully");
    expect(res.body.resource).toMatchObject({ title: "Renamed", author: "", tags: [], status: "Draft" });
    expect(
      (await ctx.api.put(`/api/resources/${newObjectId()}`).set(bearer(adminToken)).send(validResource())).status,
    ).toBe(404);
  });

  it("toggles status and featured, and deletes", async () => {
    const id = (await create()).body.resource._id;
    const published = await ctx.api.patch(`/api/resources/${id}/status`).set(bearer(adminToken));
    expect(published.body).toMatchObject({
      message: "Resource status updated to Published",
      resource: { status: "Published" },
    });
    const featured = await ctx.api.patch(`/api/resources/${id}/featured`).set(bearer(adminToken));
    expect(featured.body).toMatchObject({
      message: "Resource featured state updated to true",
      resource: { featured: true },
    });

    const deleted = await ctx.api.delete(`/api/resources/${id}`).set(bearer(adminToken));
    expect(deleted.body.message).toBe("Resource deleted successfully");
    expect((await ctx.api.delete(`/api/resources/${id}`).set(bearer(adminToken))).status).toBe(404);
    expect((await ctx.api.patch(`/api/resources/${id}/status`).set(bearer(adminToken))).status).toBe(404);
  });
});

describe("public access", () => {
  let draftId: string;
  let publishedId: string;

  beforeAll(async () => {
    draftId = (await create({ title: "Hidden draft" })).body.resource._id;
    publishedId = (
      await create({
        title: "Lean Canvas Template",
        type: "Template",
        category: "Templates",
        status: "Published",
        featured: true,
        tags: ["canvas"],
      })
    ).body.resource._id;
    await create({ title: "Udyam Guide", status: "Published" });
  });

  it("lists only published resources, with search, type and featured filters", async () => {
    const all = await ctx.api.get("/api/resources");
    expect(all.status).toBe(200);
    expect(all.body.resources.every((r: { status: string }) => r.status === "Published")).toBe(true);

    const search = await ctx.api.get("/api/resources").query({ search: "canvas" });
    expect(search.body.resources.map((r: { title: string }) => r.title)).toEqual(["Lean Canvas Template"]);

    const byType = await ctx.api.get("/api/resources").query({ type: "Template" });
    expect(byType.body.resources.map((r: { title: string }) => r.title)).toEqual(["Lean Canvas Template"]);

    const unknownType = await ctx.api.get("/api/resources").query({ type: "Hologram" });
    expect(unknownType.body.resources).toEqual([]);

    const featured = await ctx.api.get("/api/resources").query({ featured: "true" });
    expect(featured.body.resources.map((r: { title: string }) => r.title)).toEqual(["Lean Canvas Template"]);
  });

  it("treats search text literally", async () => {
    const started = Date.now();
    const res = await ctx.api.get("/api/resources").query({ search: "(a+)+$", category: "[" });
    expect(res.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("hides drafts from everyone but admins", async () => {
    expect((await ctx.api.get(`/api/resources/${draftId}`)).status).toBe(404);
    expect((await ctx.api.get(`/api/resources/${draftId}`).set(bearer(studentToken))).status).toBe(404);
    expect((await ctx.api.get(`/api/resources/${draftId}`).set(bearer(adminToken))).status).toBe(200);
    expect((await ctx.api.get(`/api/resources/${publishedId}`)).status).toBe(200);

    const adminList = await ctx.api.get("/api/resources/admin").set(bearer(adminToken));
    expect(adminList.body.resources.some((r: { _id: string }) => r._id === draftId)).toBe(true);
    expect((await ctx.api.get("/api/resources/admin").set(bearer(studentToken))).status).toBe(403);
  });

  it("counts views and downloads for published resources only", async () => {
    expect((await ctx.api.post(`/api/resources/${draftId}/view`)).status).toBe(404);
    expect((await ctx.api.post(`/api/resources/${publishedId}/view`)).body).toEqual({ views: 1 });
    expect((await ctx.api.post(`/api/resources/${publishedId}/download`)).body).toEqual({ downloads: 1 });
    expect((await ctx.api.post(`/api/resources/${draftId}/download`)).status).toBe(404);
  });
});
