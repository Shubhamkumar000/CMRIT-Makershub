import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loginAdmin, registerStudent } from "../../test/fixtures.js";
import { setupTestApp, type TestContext, type Agent } from "../../test/harness.js";

// Cloudinary is deliberately not configured in tests, so successful uploads are not exercised here.
let ctx: TestContext;
let adminAgent: Agent;
let studentAgent: Agent;
const png = Buffer.from("89504e470d0a1a0a", "hex");

beforeAll(async () => {
  ctx = await setupTestApp();
  adminAgent = (await loginAdmin(ctx)).agent;
  studentAgent = (await registerStudent(ctx)).agent;
});
afterAll(async () => {
  await ctx.close();
});

describe("POST /api/uploads/event-image", () => {
  it("requires an admin", async () => {
    expect((await ctx.api.post("/api/uploads/event-image").attach("image", png, "a.png")).status).toBe(401);
    const asStudent = await studentAgent.post("/api/uploads/event-image").attach("image", png, "a.png");
    expect(asStudent.status).toBe(403);
  });

  it("reports when file storage is not configured", async () => {
    const res = await adminAgent.post("/api/uploads/event-image").attach("image", png, "a.png");
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Cloudinary is not configured on server");
  });

  it("rejects non-image files with 400", async () => {
    const res = await adminAgent
      .post("/api/uploads/event-image")
      .attach("image", Buffer.from("hello"), { filename: "a.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Upload a JPG, PNG, WebP or GIF image");
  });
});

describe("POST /api/uploads/resource-file", () => {
  it("requires an admin", async () => {
    const asStudent = await studentAgent
      .post("/api/uploads/resource-file")
      .attach("file", Buffer.from("%PDF-1.4"), { filename: "a.pdf", contentType: "application/pdf" });
    expect(asStudent.status).toBe(403);
  });

  it("rejects unsupported file types with 400", async () => {
    const res = await adminAgent
      .post("/api/uploads/resource-file")
      .attach("file", Buffer.from("MZ"), { filename: "a.exe", contentType: "application/x-msdownload" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Unsupported file format/);
  });
});
