import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../test/harness.js";
import { migrateStartups, planApplicationUpgrade } from "./startups-migration.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

const oldApplication = (overrides: Record<string, unknown> = {}) => ({
  _id: new ObjectId(),
  applicationId: "CMRIT-STARTUP-2026-12345",
  applicantType: "student",
  ventureStage: "startup",
  status: "Under Review",
  adminNotes: "Promising",
  reviewHistory: [
    {
      status: "Submitted",
      note: "Application successfully received.",
      changedBy: "Asha",
      changedAt: new Date("2026-08-01"),
    },
  ],
  formData: {
    founderInformation: {
      name: "Asha Rao",
      email: "asha@example.com",
      phone: "9876543210",
      linkedin: "https://linkedin.com/in/asha",
    },
    startupBasics: { name: "Rao Robotics", elevatorPitch: "Affordable robots." },
  },
  publicProfile: {
    startupName: "Rao Robotics",
    shortDescription: "Robots for small warehouses",
    socialLinks: ["https://www.instagram.com/rao"],
  },
  published: false,
  createdAt: new Date("2026-08-01"),
  ...overrides,
});

describe("planApplicationUpgrade", () => {
  it("moves personal details out of the answers and keeps the history", () => {
    const plan = planApplicationUpgrade(oldApplication())!;
    expect(plan.set).toMatchObject({
      reference: "CMRIT-STARTUP-2026-12345",
      track: "startup",
      status: "in_review",
      ventureName: "Rao Robotics",
      applicant: { name: "Asha Rao", email: "asha@example.com", institution: "CMRIT", accountType: "student" },
      answers: {
        founderInformation: { linkedin: "https://linkedin.com/in/asha" },
        startupBasics: { name: "Rao Robotics" },
      },
      legacy: true,
    });
    expect(plan.set.events.at(-1)).toMatchObject({
      action: "note",
      internalNote: "Notes from the older system: Promising",
    });
    expect(plan.publish).toBeNull();
    expect(planApplicationUpgrade({ ...oldApplication(), track: "idea" })).toBeNull();
  });
});

describe("migrateStartups", () => {
  it("changes nothing on a dry run, then converts and creates startups for incubated or published ones", async () => {
    const owner = new ObjectId();
    await ctx.db.collection("startupapplications").insertMany([
      oldApplication(),
      oldApplication({
        _id: new ObjectId(),
        applicationId: "CMRIT-IDEA-1",
        status: "Incubated",
        published: true,
        user: owner,
      }),
      oldApplication({ _id: new ObjectId(), applicationId: "CMRIT-IDEA-2", status: "Incubated", published: true }),
    ]);
    const lines: string[] = [];
    const dry = await migrateStartups(ctx.db, { apply: false, log: (line) => lines.push(String(line)) });
    expect(dry).toEqual({ applications: 3, startups: 1, publishedWithoutAccount: 1 });
    expect(await ctx.db.collection("startups").countDocuments()).toBe(0);

    await migrateStartups(ctx.db, { apply: true, log: () => undefined });
    const startup = await ctx.db.collection("startups").findOne({ founderId: owner });
    expect(startup).toMatchObject({
      slug: "rao-robotics",
      feed: { status: "live" },
      profile: { links: [{ label: "instagram.com", url: "https://www.instagram.com/rao" }] },
    });
    expect(await ctx.db.collection("startupmembers").findOne({ startupId: startup!._id })).toMatchObject({
      role: "founder",
    });
    expect(await ctx.db.collection("startupapplications").findOne({ reference: "CMRIT-IDEA-1" })).toMatchObject({
      status: "incubated",
      startupId: startup!._id,
    });
    expect(await ctx.db.collection("startupapplications").findOne({ reference: "CMRIT-IDEA-2" })).toMatchObject({
      status: "in_review",
    });

    // A second run finds nothing to do.
    expect(await migrateStartups(ctx.db, { apply: true, log: () => undefined })).toEqual({
      applications: 0,
      startups: 0,
      publishedWithoutAccount: 0,
    });
  });

  it("survives broken links and keeps one application in progress per person", async () => {
    const owner = new ObjectId();
    await ctx.db.collection("startupapplications").insertMany([
      oldApplication({
        _id: new ObjectId(),
        applicationId: "OLD-1",
        user: owner,
        createdAt: new Date("2026-01-01"),
        status: "Submitted",
      }),
      oldApplication({
        _id: new ObjectId(),
        applicationId: "OLD-2",
        user: owner,
        createdAt: new Date("2026-02-01"),
        status: "Under Review",
      }),
      oldApplication({
        _id: new ObjectId(),
        applicationId: "OLD-3",
        user: new ObjectId(),
        status: "Incubated",
        publicProfile: { startupName: "Linky", socialLinks: ["https://", "http://a b", "https://linky.in"] },
        published: true,
      }),
    ]);
    await migrateStartups(ctx.db, { apply: true, log: () => undefined });
    expect(await ctx.db.collection("startupapplications").findOne({ reference: "OLD-1" })).toMatchObject({
      status: "withdrawn",
    });
    expect(await ctx.db.collection("startupapplications").findOne({ reference: "OLD-2" })).toMatchObject({
      status: "in_review",
    });
    expect(await ctx.db.collection("startups").findOne({ slug: "linky" })).toMatchObject({
      profile: { links: [{ label: "linky.in", url: "https://linky.in" }] },
    });
    expect(await migrateStartups(ctx.db, { apply: true, log: () => undefined })).toEqual({
      applications: 0,
      startups: 0,
      publishedWithoutAccount: 0,
    });
  });
});
