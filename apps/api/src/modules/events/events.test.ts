import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import { loginAdmin, registerStudent, validEvent } from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

const POSTER = "https://res.cloudinary.com/makershub-test/image/upload/v1/cmrit-makerspace/events/poster.jpg";
const NOW = new Date("2027-01-10T10:00:00+05:30");

let ctx: TestContext;
let admin: Agent;

beforeAll(async () => {
  ctx = await setupTestApp({
    CLOUDINARY_CLOUD_NAME: "makershub-test",
    CLOUDINARY_API_KEY: "k",
    CLOUDINARY_API_SECRET: "s",
  });
  admin = (await loginAdmin(ctx)).agent;
  setClockForTests(NOW);
});
afterEach(() => setClockForTests(NOW));
afterAll(async () => {
  setClockForTests(null);
  await ctx.close();
});

const create = (body: Record<string, unknown>, publish = true) =>
  admin.post(`/api/events${publish ? "?publish=true" : ""}`).send(validEvent(body));

describe("events", () => {
  it("saves drafts privately and shows published events to everyone", async () => {
    const draft = await create({ title: "Draft only" }, false);
    expect(draft.status).toBe(201);
    expect(draft.body.event).toMatchObject({ status: "draft", slug: "draft-only" });
    const live = await create({ title: "Robotics Workshop", type: "Workshop", posterUrl: POSTER });
    expect(live.body.event).toMatchObject({ status: "published", posterUrl: POSTER });

    const list = await ctx.api.get("/api/events");
    const titles = list.body.events.map((e: { title: string }) => e.title);
    expect(titles).toContain("Robotics Workshop");
    expect(titles).not.toContain("Draft only");
    const page = await ctx.api.get(`/api/events/public/${live.body.event.slug}`);
    expect(page.body.event).toMatchObject({ title: "Robotics Workshop", registrationUrl: "https://forms.gle/example" });
    expect((await ctx.api.get(`/api/events/public/${draft.body.event.slug}`)).status).toBe(404);
  });

  it("lets only the admin delete an event, for good", async () => {
    const event = (await create({ title: "Delete me" })).body.event;
    const student = await registerStudent(ctx);
    expect((await student.agent.delete(`/api/events/${event.id}`)).status).toBe(403);
    expect((await admin.delete(`/api/events/${event.id}`)).body.message).toBe("Event deleted");
    expect((await ctx.api.get(`/api/events/public/${event.slug}`)).status).toBe(404);
    expect((await admin.get(`/api/events/admin/${event.id}`)).status).toBe(404);
    expect((await admin.delete(`/api/events/${event.id}`)).status).toBe(404);
  });

  it("checks dates, links and uploads", async () => {
    expect((await create({ endsAt: "2027-01-14T09:00:00+05:30" })).body.message).toBe(
      "The event must end after it starts",
    );
    expect((await create({ registrationUrl: "forms.gle/x" })).body.message).toBe(
      "Registration link must be a full link starting with https://",
    );
    expect((await create({ posterUrl: "https://evil.example/p.jpg" })).body.message).toBe(
      "Upload the poster and photos from this page",
    );
    const student = await registerStudent(ctx);
    expect((await student.agent.post("/api/events").send(validEvent())).status).toBe(403);
  });

  it("lists upcoming events soonest first, then ended ones, and keeps ended events until archived", async () => {
    const later = await create({
      title: "Later",
      startsAt: "2027-03-01T09:00:00+05:30",
      endsAt: "2027-03-01T17:00:00+05:30",
    });
    const sooner = await create({
      title: "Sooner",
      startsAt: "2027-02-01T09:00:00+05:30",
      endsAt: "2027-02-01T17:00:00+05:30",
    });
    const past = await create({
      title: "Last month",
      startsAt: "2026-12-01T09:00:00+05:30",
      endsAt: "2026-12-01T17:00:00+05:30",
    });
    const titles = (await ctx.api.get("/api/events")).body.events.map((e: { title: string }) => e.title);
    expect(titles.indexOf("Sooner")).toBeLessThan(titles.indexOf("Later"));
    expect(titles.indexOf("Later")).toBeLessThan(titles.indexOf("Last month"));

    // After the event: new poster and results, still on the home page until archived.
    const updated = await admin
      .patch(`/api/events/${past.body.event.id}`)
      .send({ posterUrl: POSTER, results: "Winners: Team Alpha, Team Beta" });
    expect(updated.body.event).toMatchObject({
      results: "Winners: Team Alpha, Team Beta",
      title: "Last month",
      type: "Hackathon",
    });
    await admin.post(`/api/events/${past.body.event.id}/status`).send({ status: "archived" });
    const after = (await ctx.api.get("/api/events")).body.events.map((e: { title: string }) => e.title);
    expect(after).not.toContain("Last month");
    const archived = await admin.get("/api/events/admin?status=archived");
    expect(archived.body.events.map((e: { title: string }) => e.title)).toContain("Last month");
    void later;
    void sooner;
  });
});
