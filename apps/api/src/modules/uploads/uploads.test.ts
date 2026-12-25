import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, loginAdmin, registerStudent } from "../../test/fixtures.js";
import { IS_LEGACY, setupTestApp, type TestContext } from "../../test/harness.js";

// Cloudinary is deliberately not configured in tests, so successful uploads are not exercised here.
let ctx: TestContext;
let adminToken: string;
let studentToken: string;
const png = Buffer.from("89504e470d0a1a0a", "hex");

beforeAll(async () => {
  ctx = await setupTestApp();
  adminToken = (await loginAdmin(ctx)).token;
  studentToken = (await registerStudent(ctx)).token;
});
afterAll(async () => {
  await ctx.close();
});

describe("POST /api/uploads/event-image", () => {
  it("requires an admin", async () => {
    expect((await ctx.api.post("/api/uploads/event-image").attach("image", png, "a.png")).status).toBe(401);
    const asStudent = await ctx.api.post("/api/uploads/event-image").set(bearer(studentToken)).attach("image", png, "a.png");
    expect(asStudent.status).toBe(403);
  });

  it("reports when file storage is not configured", async () => {
    const res = await ctx.api.post("/api/uploads/event-image").set(bearer(adminToken)).attach("image", png, "a.png");
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Cloudinary is not configured on server");
  });

  it.skipIf(IS_LEGACY)("rejects non-image files with 400 (previously a generic 500)", async () => {
    const res = await ctx.api
      .post("/api/uploads/event-image")
      .set(bearer(adminToken))
      .attach("image", Buffer.from("hello"), { filename: "a.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Only image files are allowed");
  });
});

describe("POST /api/uploads/resource-file", () => {
  it("requires an admin", async () => {
    const asStudent = await ctx.api
      .post("/api/uploads/resource-file")
      .set(bearer(studentToken))
      .attach("file", Buffer.from("%PDF-1.4"), { filename: "a.pdf", contentType: "application/pdf" });
    expect(asStudent.status).toBe(403);
  });

  it.skipIf(IS_LEGACY)("rejects unsupported file types with 400 (previously a generic 500)", async () => {
    const res = await ctx.api
      .post("/api/uploads/resource-file")
      .set(bearer(adminToken))
      .attach("file", Buffer.from("MZ"), { filename: "a.exe", contentType: "application/x-msdownload" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Unsupported file format/);
  });
});
