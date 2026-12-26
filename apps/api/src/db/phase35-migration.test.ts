import { ObjectId } from "mongodb";
import { afterAll, beforeAll, expect, it } from "vitest";
import { setupTestApp, type TestContext } from "../test/harness.js";
import { LISTED_FACULTY_STARTUPS, migratePhase35, parseOldEventTimes } from "./phase35-migration.js";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await setupTestApp();
});
afterAll(async () => {
  await ctx.close();
});

it("reads the older free-text event dates", () => {
  const times = parseOldEventTimes("Oct 12 2026", "02:00 PM - 05:00 PM")!;
  expect(times.startsAt.toISOString()).toBe("2026-10-12T08:30:00.000Z");
  expect(times.endsAt.toISOString()).toBe("2026-10-12T11:30:00.000Z");
  expect(parseOldEventTimes("someday", "")).toBeNull();
});

it("converts events and MSME records, lists the faculty startups, and is safe to run again", async () => {
  const owner = new ObjectId();
  await ctx.db.collection("events").insertMany([
    {
      title: "IoT Workshop",
      description: "Hands-on",
      date: "Oct 12 2026",
      time: "10:00 AM",
      venue: "Lab",
      image: "",
      createdAt: new Date(),
    },
    { title: "Mystery", description: "?", date: "TBD", time: "", venue: "", createdAt: new Date() },
  ]);
  const old = (status: string, udyam: string) => ({
    userId: owner,
    businessName: `Biz ${udyam}`,
    founderName: "Asha",
    email: "a@example.com",
    phone: "98",
    udyamNumber: udyam,
    registrationDate: new Date("2020-01-01"),
    businessType: "Private Limited",
    sector: "Food",
    productService: "Snacks",
    description: "We make snacks.",
    businessStage: "Growing",
    supportRequired: ["Mentorship"],
    status,
    referenceId: `REF-${udyam}`,
    createdAt: new Date(),
  });
  await ctx.db.collection("msmes").createIndex({ referenceId: 1 }, { unique: true });
  const active = await ctx.db.collection("msmes").insertOne(old("Active", "UDYAM-KR-01-0000001"));
  await ctx.db.collection("msmes").insertOne(old("Completed", "UDYAM-KR-01-0000003"));
  await ctx.db.collection("msmes").insertOne(old("Under Review", "UDYAM-KR-01-0000002"));
  await ctx.db.collection("supportrequests").insertOne({
    msmeId: active.insertedId,
    category: "Mentorship",
    description: "Need help",
    expectedTimeline: "2 weeks",
    status: "Assigned",
    updates: [{ status: "Assigned", note: "Assigned to Dr. Rao", date: new Date() }],
  });

  const dry = await migratePhase35(ctx.db, { apply: false, log: () => undefined });
  expect(dry).toMatchObject({ events: 2, eventsAsDrafts: 1, businesses: 2, msmeRequests: 1, supportRequests: 1 });
  expect(dry.listedStartups).toBe(LISTED_FACULTY_STARTUPS.length);
  expect(await ctx.db.collection("startups").countDocuments()).toBe(0);

  await migratePhase35(ctx.db, { apply: true, log: () => undefined });
  expect(await ctx.db.collection("events").findOne({ title: "IoT Workshop" })).toMatchObject({
    status: "published",
    slug: "iot-workshop",
  });
  expect(await ctx.db.collection("events").findOne({ title: "Mystery" })).toMatchObject({ status: "draft" });
  expect(await ctx.db.collection("msmes").findOne({ _id: active.insertedId })).toMatchObject({
    status: "active",
    ownerId: owner,
    organisationType: "Private Limited Company",
    contactName: "Asha",
  });
  expect(await ctx.db.collection("msmeapplications").findOne({ udyamNumber: "UDYAM-KR-01-0000002" })).toMatchObject({
    status: "new",
    userId: owner,
  });
  expect(await ctx.db.collection("supportrequests").findOne({ businessId: active.insertedId })).toMatchObject({
    status: "approved",
    category: "Mentorship",
  });
  const agriharaa = await ctx.db.collection("startups").findOne({ "profile.name": "Agriharaa" });
  expect(agriharaa).toMatchObject({
    source: "admin",
    feed: { status: "live" },
    listedFounders: [{ name: "Mrs. Preeti Jacob", kind: "faculty" }],
  });

  expect(await migratePhase35(ctx.db, { apply: true, log: () => undefined })).toEqual({
    events: 0,
    eventsAsDrafts: 0,
    businesses: 0,
    msmeRequests: 0,
    supportRequests: 0,
    listedStartups: 0,
  });

  // A run that stopped after copying a request but before removing the old record can be run again.
  await ctx.db.collection("msmes").insertOne(old("Under Review", "UDYAM-KR-01-0000002"));
  await expect(migratePhase35(ctx.db, { apply: true, log: () => undefined })).resolves.toMatchObject({
    msmeRequests: 1,
  });
  expect(await ctx.db.collection("msmeapplications").countDocuments({ udyamNumber: "UDYAM-KR-01-0000002" })).toBe(1);
  expect(await ctx.db.collection("msmes").countDocuments({ udyamNumber: "UDYAM-KR-01-0000002" })).toBe(0);
});
