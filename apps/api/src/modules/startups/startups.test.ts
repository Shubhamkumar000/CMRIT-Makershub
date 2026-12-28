import { ObjectId } from "mongodb";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import {
  ideaAnswers,
  incubatedStartup,
  loadTestTools,
  loginAdmin,
  registerMember,
  type TestTools,
} from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

const CLOUD = "https://res.cloudinary.com/makershub-test";
const VIDEO = { kind: "video", url: `${CLOUD}/video/upload/v1/cmrit-makerspace/startup-media/pitch.mp4`, duration: 75 };
const PHOTO = { kind: "image", url: `${CLOUD}/image/upload/v1/cmrit-makerspace/attachments/lab.jpg` };
// Saturday 26 Dec 2026, 10:00 IST
const NOW = new Date("2026-12-26T10:00:00+05:30");

let ctx: TestContext;
let tools: TestTools;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

beforeAll(async () => {
  ctx = await setupTestApp({
    CLOUDINARY_CLOUD_NAME: "makershub-test",
    CLOUDINARY_API_KEY: "k",
    CLOUDINARY_API_SECRET: "s",
  });
  tools = await loadTestTools();
  tools.setAiProviderForTests(null);
  admin = await loginAdmin(ctx);
});
beforeEach(() => {
  setClockForTests(NOW);
  tools.clearOutbox();
});
afterEach(() => setClockForTests(null));
afterAll(async () => {
  tools.setAiProviderForTests(undefined);
  await ctx.close();
});

const ideaAnswersFor = (title: string) => ideaAnswers({ ideaBasics: { ...ideaAnswers().ideaBasics, title } });

const readyProfile = (name = "Compostly") => ({
  name,
  tagline: "Compost, without guesswork",
  about: "We make home composting reliable with cheap sensors and a friendly phone app.",
  stage: "Prototype",
  media: [VIDEO, PHOTO],
});

async function goLive(founder: Agent, slug: string, profile = readyProfile()) {
  expect((await founder.put(`/api/startups/${slug}/profile`).send(profile)).status).toBe(200);
  expect((await founder.post(`/api/startups/${slug}/feed/submit`)).status).toBe(200);
  expect((await admin.agent.post(`/api/startups/${slug}/feed/moderate`).send({ action: "approve" })).status).toBe(200);
}

describe("access", () => {
  it("opens the dashboard for the team and the admin only", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const stranger = await registerMember(ctx);
    expect((await founder.agent.get(`/api/startups/${startup.slug}`)).body.startup.viewerRole).toBe("founder");
    expect((await admin.agent.get(`/api/startups/${startup.id}`)).body.startup.viewerRole).toBe("admin");
    expect((await stranger.agent.get(`/api/startups/${startup.slug}`)).status).toBe(404);
    expect((await stranger.agent.get(`/api/startups/${startup.slug}/budget`)).status).toBe(404);
    expect((await ctx.api.get(`/api/startups/${startup.slug}`)).status).toBe(401);
  });
});

describe("startups the admin adds", () => {
  it("go on the feed with their listed founders, and the founder can be invited later", async () => {
    const res = await admin.agent.post("/api/startups").send({
      name: "Tech Force Labs",
      tagline: "Hardware for defence equipment",
      about: "Defence hardware components.",
      sector: "Defence",
      founders: [{ name: "Mr. P. Velraj Kumar", kind: "faculty" }],
    });
    expect(res.status).toBe(201);
    expect(res.body.startup).toMatchObject({
      founderName: "Mr. P. Velraj Kumar",
      founderTag: "Faculty · CMRIT",
      hasFounderAccount: false,
    });
    const page = await ctx.api.get(`/api/startups/public/${res.body.startup.slug}`);
    expect(page.body.startup.founders).toEqual([
      { name: "Mr. P. Velraj Kumar", tag: "Faculty · CMRIT", kind: "faculty" },
    ]);
    const faculty = await ctx.api.get("/api/startups/feed?kind=faculty");
    expect(faculty.body.startups.map((s: { slug: string }) => s.slug)).toContain(res.body.startup.slug);

    // Only the admin can invite a founder, and only while there is none.
    const someone = await registerMember(ctx, "faculty", { name: "Velraj Kumar" });
    const invite = await admin.agent
      .post(`/api/startups/${res.body.startup.id}/team/invites`)
      .send({ email: someone.email, role: "founder" });
    expect(invite.status).toBe(201);
    const invites = await someone.agent.get("/api/startups/invites");
    await someone.agent.post(`/api/startups/invites/${invites.body.invites[0].id}/respond`).send({ accept: true });
    const view = await someone.agent.get(`/api/startups/${res.body.startup.slug}`);
    expect(view.body.startup).toMatchObject({
      viewerRole: "founder",
      hasFounderAccount: true,
      founderName: "Velraj Kumar",
    });
    const again = await admin.agent
      .post(`/api/startups/${res.body.startup.id}/team/invites`)
      .send({ email: "x@example.com", role: "founder" });
    expect(again.body.message).toBe("This startup already has a founder");
    // Searchable by the founder who joined.
    const found = await admin.agent.get("/api/startups?q=velraj");
    expect(found.body.startups.map((s: { id: string }) => s.id)).toContain(res.body.startup.id);
  });

  it("keeps the other listed founders on the card when one of them joins", async () => {
    const res = await admin.agent.post("/api/startups").send({
      name: "Two Founders Labs",
      tagline: "Two founders",
      about: "Two listed founders.",
      sector: "Energy",
      founders: [
        { name: "Mrs. Preeti Jacob", kind: "faculty" },
        { name: "Dr. Kiran Rao", kind: "faculty" },
      ],
    });
    const preeti = await registerMember(ctx, "faculty", { name: "Preeti Jacob" });
    await admin.agent
      .post(`/api/startups/${res.body.startup.id}/team/invites`)
      .send({ email: preeti.email, role: "founder" });
    const invites = await preeti.agent.get("/api/startups/invites");
    await preeti.agent.post(`/api/startups/invites/${invites.body.invites[0].id}/respond`).send({ accept: true });
    const page = await ctx.api.get(`/api/startups/public/${res.body.startup.slug}`);
    expect(page.body.startup.founders.map((f: { name: string }) => f.name)).toEqual(["Preeti Jacob", "Dr. Kiran Rao"]);
  });
});

describe("startups the admin adds: safeguards", () => {
  const added = (name: string, extra: Record<string, unknown> = {}) =>
    admin.agent.post("/api/startups").send({
      name,
      tagline: "A tagline",
      about: "About it.",
      sector: "Energy",
      founders: [{ name: "Dr. A. Rao", kind: "faculty" }],
      ...extra,
    });

  it("checks the founder's email before adding anything", async () => {
    const res = await added("Admin Founder Labs", { founderEmail: "admin@cmrit.ac.in" });
    expect(res.status).toBe(409);
    expect(await ctx.db.collection("startups").countDocuments({ "profile.name": "Admin Founder Labs" })).toBe(0);
  });

  it("keeps one founder when two founder invites are accepted at the same moment", async () => {
    const startup = (await added("Twin Founder Labs")).body.startup;
    const [a, b] = [await registerMember(ctx, "faculty"), await registerMember(ctx, "faculty")];
    for (const person of [a, b]) {
      await admin.agent.post(`/api/startups/${startup.id}/team/invites`).send({ email: person.email, role: "founder" });
    }
    const inviteOf = async (person: typeof a) => (await person.agent.get("/api/startups/invites")).body.invites[0].id;
    const [ia, ib] = [await inviteOf(a), await inviteOf(b)];
    await Promise.all([
      a.agent.post(`/api/startups/invites/${ia}/respond`).send({ accept: true }),
      b.agent.post(`/api/startups/invites/${ib}/respond`).send({ accept: true }),
    ]);
    const members = await ctx.db
      .collection("startupmembers")
      .find({ startupId: new ObjectId(startup.id) })
      .toArray();
    expect(members.map((m) => m.role).sort()).toEqual(["cofounder", "founder"]);
    const stored = await ctx.db.collection("startups").findOne({ "profile.name": "Twin Founder Labs" });
    expect(String(stored!.founderId)).toBe(String(members.find((m) => m.role === "founder")!.userId));
  });
});

describe("slugs", () => {
  it("never gives a startup a slug used by the API's own paths", async () => {
    const founder = await registerMember(ctx);
    const application = await founder.agent
      .post("/api/applications")
      .send({ track: "idea", answers: { ...ideaAnswersFor("Feed") }, consent: true });
    const res = await admin.agent.post(`/api/applications/${application.body.application.id}/incubate`).send({});
    expect(res.body.startup.slug).toMatch(/^feed-[a-f0-9]{4}$/);
    expect((await founder.agent.get(`/api/startups/${res.body.startup.slug}`)).body.startup.name).toBe("Feed");
  });
});

describe("team", () => {
  it("invites by email; the person sees it after registering and joins on accepting", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const email = `cofounder.${Date.now()}@example.com`;
    const invite = await founder.agent
      .post(`/api/startups/${startup.slug}/team/invites`)
      .send({ email, role: "cofounder", title: "CTO" });
    expect(invite.status).toBe(201);
    expect(tools.getOutbox().find((e) => e.to === email)!.subject).toContain("Join Compostly");
    expect(
      (await founder.agent.post(`/api/startups/${startup.slug}/team/invites`).send({ email, role: "member" })).status,
    ).toBe(409);

    const someoneElse = await registerMember(ctx, "visitor");
    expect(
      (await someoneElse.agent.post(`/api/startups/invites/${invite.body.invite.id}/respond`).send({ accept: true }))
        .status,
    ).toBe(404);

    const invitee = await registerMember(ctx, "visitor", { email, name: "Neha" });
    const mine = await invitee.agent.get("/api/startups/invites");
    expect(mine.body.invites).toEqual([
      expect.objectContaining({
        role: "cofounder",
        invitedBy: "Asha Rao",
        startup: expect.objectContaining({ name: "Compostly" }),
      }),
    ]);
    const accepted = await invitee.agent
      .post(`/api/startups/invites/${mine.body.invites[0].id}/respond`)
      .send({ accept: true });
    expect(accepted.body.startup.slug).toBe(startup.slug);

    const teamView = await invitee.agent.get(`/api/startups/${startup.slug}/team`);
    expect(
      teamView.body.members.map((m: { name: string; role: string; title: string }) => [m.name, m.role, m.title]),
    ).toEqual([
      ["Asha Rao", "founder", ""],
      ["Neha", "cofounder", "CTO"],
    ]);
    // Only the founder manages the team; a co-founder can still leave.
    expect(
      (
        await invitee.agent
          .post(`/api/startups/${startup.slug}/team/invites`)
          .send({ email: "x@example.com", role: "member" })
      ).status,
    ).toBe(403);
    const founderId = teamView.body.members[0].userId;
    expect((await invitee.agent.delete(`/api/startups/${startup.slug}/team/members/${founderId}`)).status).toBe(403);
    expect(
      (
        await invitee.agent.delete(
          `/api/startups/${startup.slug}/team/members/${accepted.body.startup ? teamView.body.members[1].userId : ""}`,
        )
      ).status,
    ).toBe(200);
    expect((await invitee.agent.get(`/api/startups/${startup.slug}`)).status).toBe(404);
  });
});

describe("feed", () => {
  it("goes live only after the admin approves a ready profile", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin, { name: "Lead Founder" });
    const outside = await founder.agent
      .put(`/api/startups/${startup.slug}/profile`)
      .send({ ...readyProfile(), media: [{ kind: "video", url: "https://evil.example/v.mp4" }] });
    expect(outside.body.message).toBe("Photos and videos must be uploaded from this page");

    await founder.agent
      .put(`/api/startups/${startup.slug}/profile`)
      .send({ ...readyProfile("Greenbin"), media: [PHOTO] });
    const notReady = await founder.agent.post(`/api/startups/${startup.slug}/feed/submit`);
    expect(notReady.body.message).toBe("Add a pitch video as the first slide: you explaining your startup.");

    await founder.agent.put(`/api/startups/${startup.slug}/profile`).send(readyProfile("Greenbin"));
    expect((await founder.agent.post(`/api/startups/${startup.slug}/feed/submit`)).body.startup.feed.status).toBe(
      "pending",
    );
    expect((await ctx.api.get(`/api/startups/public/${startup.slug}`)).status).toBe(404);

    const rejected = await admin.agent
      .post(`/api/startups/${startup.slug}/feed/moderate`)
      .send({ action: "reject", reason: "Video is too dark" });
    expect(rejected.body.startup.feed).toMatchObject({ status: "rejected", rejectionReason: "Video is too dark" });
    await founder.agent.post(`/api/startups/${startup.slug}/feed/submit`);
    await admin.agent.post(`/api/startups/${startup.slug}/feed/moderate`).send({ action: "approve" });

    const page = await ctx.api.get(`/api/startups/public/${startup.slug}`);
    expect(page.body.startup).toMatchObject({
      name: "Greenbin",
      founders: [{ name: "Lead Founder", tag: "Student · CMRIT", kind: "student" }],
      media: [expect.objectContaining({ kind: "video" }), expect.objectContaining({ kind: "image" })],
    });
    const feed = await ctx.api.get("/api/startups/feed");
    expect(feed.body.startups.some((s: { slug: string }) => s.slug === startup.slug)).toBe(true);

    // Taken off by the team, then by the admin.
    await founder.agent.post(`/api/startups/${startup.slug}/feed/visibility`).send({ visible: false });
    expect((await ctx.api.get(`/api/startups/public/${startup.slug}`)).status).toBe(404);
    await founder.agent.post(`/api/startups/${startup.slug}/feed/visibility`).send({ visible: true });
    await admin.agent
      .post(`/api/startups/${startup.slug}/feed/moderate`)
      .send({ action: "hide", reason: "Under review" });
    expect((await ctx.api.get(`/api/startups/public/${startup.slug}`)).status).toBe(404);
  });

  it("tags founders by account, filters by kind and pages with a cursor", async () => {
    const visitor = await incubatedStartup(ctx, admin, { accountType: "visitor", name: "Outside Founder" });
    await goLive(visitor.founder.agent, visitor.startup.slug, readyProfile("Visitorly"));
    const page = await ctx.api.get(`/api/startups/public/${visitor.startup.slug}`);
    expect(page.body.startup.founders[0]).toMatchObject({ tag: "RVCE", kind: "other" });

    const others = await ctx.api.get("/api/startups/feed?kind=other");
    expect(others.body.startups.map((s: { slug: string }) => s.slug)).toContain(visitor.startup.slug);
    const students = await ctx.api.get("/api/startups/feed?kind=student");
    expect(students.body.startups.map((s: { slug: string }) => s.slug)).not.toContain(visitor.startup.slug);

    for (let i = 0; i < 8; i += 1) {
      const { founder, startup } = await incubatedStartup(ctx, admin);
      await goLive(founder.agent, startup.slug, readyProfile(`Batch ${i}`));
    }
    const first = await ctx.api.get("/api/startups/feed");
    expect(first.body.startups).toHaveLength(8);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await ctx.api.get(`/api/startups/feed?cursor=${first.body.nextCursor}`);
    const firstIds = new Set(first.body.startups.map((s: { id: string }) => s.id));
    expect(second.body.startups.every((s: { id: string }) => !firstIds.has(s.id))).toBe(true);
  });
});

describe("connect requests", () => {
  it("needs a login, reaches the team, and is limited to one a day per startup", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    await goLive(founder.agent, startup.slug);
    const body = {
      message: "I build sensor boards and would love to help.",
      wantsToJoin: true,
      wantsToMentor: false,
      name: "Vikram",
      institution: "Bosch",
      designation: "Hardware engineer",
      place: "Bengaluru",
      phone: "9876500000",
      email: "vikram@example.com",
    };
    expect((await ctx.api.post(`/api/startups/public/${startup.slug}/connect`).send(body)).status).toBe(401);
    const fan = await registerMember(ctx, "visitor");
    expect((await fan.agent.post(`/api/startups/public/${startup.slug}/connect`).send(body)).status).toBe(201);
    expect((await fan.agent.post(`/api/startups/public/${startup.slug}/connect`).send(body)).status).toBe(409);
    expect((await founder.agent.post(`/api/startups/public/${startup.slug}/connect`).send(body)).status).toBe(409);

    const list = await founder.agent.get(`/api/startups/${startup.slug}/connect`);
    expect(list.body.requests[0]).toMatchObject({
      wantsToJoin: true,
      status: "new",
      contact: { name: "Vikram", designation: "Hardware engineer" },
    });
    const notice = await ctx.db
      .collection("notifications")
      .findOne({ type: "connect_request", title: { $regex: "Vikram" } });
    expect(notice!.body).toBe("Vikram wants to join.");
    // The incubation centre is told too, and can mark it handled.
    const adminNotice = await ctx.db
      .collection("notifications")
      .findOne({ type: "connect_request", link: `/admin/startups/${startup.id}?tab=connect` });
    expect(adminNotice).toBeTruthy();
    expect((await founder.agent.get(`/api/startups/${startup.slug}`)).body.startup.newConnectRequests).toBe(1);
    const updated = await founder.agent
      .patch(`/api/startups/${startup.slug}/connect/${list.body.requests[0].id}`)
      .send({ status: "contacted" });
    expect(updated.body.request.status).toBe("contacted");
  });
});

describe("progress", () => {
  it("takes one weekly update per week, never for the future, and tracks when updates are overdue", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const weekly = { type: "weekly", period: "2026-12-21", done: "Built the first sensor board", next: "Field test" };
    expect((await founder.agent.get(`/api/startups/${startup.slug}`)).body.startup).toMatchObject({
      weeklyUpdateDue: true,
      currentWeek: "2026-12-21",
    });
    expect(
      (await founder.agent.post(`/api/startups/${startup.slug}/updates`).send({ ...weekly, period: "2026-12-28" })).body
        .message,
    ).toBe("You can't write an update for the future");
    const created = await founder.agent.post(`/api/startups/${startup.slug}/updates`).send(weekly);
    expect(created.status).toBe(201);
    expect((await founder.agent.post(`/api/startups/${startup.slug}/updates`).send(weekly)).status).toBe(409);
    expect((await founder.agent.get(`/api/startups/${startup.slug}`)).body.startup.weeklyUpdateDue).toBe(false);

    const comment = await admin.agent
      .post(`/api/startups/${startup.slug}/updates/${created.body.update.id}/comments`)
      .send({ body: "Great progress!" });
    expect(comment.body.update.comments[0].author).toMatchObject({ role: "admin", name: "Incubation centre" });

    // Two weeks later with no new update, the startup shows as overdue for the admin.
    setClockForTests(new Date("2027-01-09T10:00:00+05:30"));
    const overdue = await admin.agent.get("/api/startups?attention=update_overdue");
    expect(overdue.body.startups.map((s: { id: string }) => s.id)).toContain(startup.id);
  });

  it("keeps a budget record with totals by category and month", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const add = (entry: Record<string, unknown>) =>
      founder.agent.post(`/api/startups/${startup.slug}/budget`).send(entry);
    await add({
      kind: "inflow",
      amount: 50000,
      date: "2026-11-02",
      title: "KSUM grant",
      category: "Grant",
      party: "KSUM",
    });
    await add({
      kind: "outflow",
      amount: 12000,
      date: "2026-11-10",
      title: "Sensors",
      category: "Hardware & materials",
    });
    await add({ kind: "outflow", amount: 3000, date: "2026-12-01", title: "Ads", category: "Marketing" });
    const budget = await admin.agent.get(`/api/startups/${startup.slug}/budget`);
    expect(budget.body.summary).toMatchObject({ totalIn: 50000, totalOut: 15000, balance: 35000 });
    expect(budget.body.summary.byMonth).toEqual([
      { month: "2026-11", inflow: 50000, outflow: 12000 },
      { month: "2026-12", inflow: 0, outflow: 3000 },
    ]);
  });

  it("threads messages between the team and the admin, with unread counts", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    await founder.agent
      .post(`/api/startups/${startup.slug}/messages`)
      .send({ body: "Can we use the lab on Saturday?" });
    const unread = await admin.agent.get("/api/startups?attention=unread");
    expect(unread.body.startups.find((s: { id: string }) => s.id === startup.id).unreadMessages).toBe(1);
    const thread = await admin.agent.get(`/api/startups/${startup.slug}/messages`);
    expect(thread.body.messages[0]).toMatchObject({ side: "startup", author: { name: "Asha Rao", role: "founder" } });
    expect(
      (await admin.agent.get("/api/startups?attention=unread")).body.startups.map((s: { id: string }) => s.id),
    ).not.toContain(startup.id);

    await admin.agent.post(`/api/startups/${startup.slug}/messages`).send({ body: "Yes, 10 to 4." });
    expect((await founder.agent.get(`/api/startups/${startup.slug}`)).body.startup.unreadMessages).toBe(1);
  });
});

describe("lifecycle", () => {
  it("discontinues only with the admin's approval, then freezes the dashboard", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    await goLive(founder.agent, startup.slug);
    const request = await founder.agent
      .post(`/api/startups/${startup.slug}/discontinue-request`)
      .send({ reason: "We are joining a bigger company" });
    expect(request.body.startup.discontinueRequest.reason).toBe("We are joining a bigger company");
    expect(
      (await founder.agent.post(`/api/startups/${startup.slug}/status`).send({ status: "discontinued" })).status,
    ).toBe(403);

    const pending = await admin.agent.get("/api/startups?attention=discontinue_requested");
    expect(pending.body.startups.map((s: { id: string }) => s.id)).toContain(startup.id);
    const decided = await admin.agent
      .post(`/api/startups/${startup.slug}/discontinue-request/decision`)
      .send({ approve: true });
    expect(decided.body.startup).toMatchObject({ status: "discontinued", discontinueRequest: null });

    expect((await ctx.api.get(`/api/startups/public/${startup.slug}`)).status).toBe(404);
    const write = await founder.agent
      .post(`/api/startups/${startup.slug}/updates`)
      .send({ type: "daily", period: "2026-12-26", note: "Still here" });
    expect(write.status).toBe(403);
    expect((await founder.agent.get(`/api/startups/${startup.slug}/updates`)).status).toBe(200);
    // Messages are frozen for the team; the centre can still write.
    expect((await founder.agent.post(`/api/startups/${startup.slug}/messages`).send({ body: "Hi" })).status).toBe(403);
    expect((await admin.agent.post(`/api/startups/${startup.slug}/messages`).send({ body: "Note" })).status).toBe(201);
  });

  it("keeps a graduated (alumni) startup on the feed", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    await goLive(founder.agent, startup.slug);
    await admin.agent
      .post(`/api/startups/${startup.slug}/status`)
      .send({ status: "graduated", reason: "Raised a seed round" });
    const page = await ctx.api.get(`/api/startups/public/${startup.slug}`);
    expect(page.body.startup.status).toBe("graduated");
  });
});
