import { ObjectId } from "mongodb";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setClockForTests } from "../../lib/clock.js";
import {
  ideaAnswers,
  loadTestTools,
  loginAdmin,
  registerMember,
  submitIdea,
  type TestTools,
} from "../../test/fixtures.js";
import type { AiProvider, StructuredRequest } from "../ai/ai.provider.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

const FILE = "https://res.cloudinary.com/makershub-test/raw/upload/v1/cmrit-makerspace/attachments/deck.pdf";

let ctx: TestContext;
let tools: TestTools;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

// An AI that records what it was sent and answers with a fixed summary (or fails).
class FakeAi implements AiProvider {
  readonly name = "fake";
  requests: StructuredRequest<unknown>[] = [];
  fail = false;
  async generate<T>(request: StructuredRequest<T>) {
    this.requests.push(request as StructuredRequest<unknown>);
    if (this.fail) throw new Error("AI is down");
    const data = {
      oneLiner: "A smart compost bin for apartments.",
      sections: [
        {
          key: "problem",
          points: [{ text: "Composting fails at home.", sources: ["ideaBasics.problemStatement", "made.up"] }],
        },
        { key: "team", points: [] },
      ],
      strengths: [{ text: "Two prototypes already built.", sources: ["finalFilter.whySelect"] }],
      gaps: [{ text: "No user interviews yet.", sources: [] }],
      questions: ["Who buys it?"],
      signals: [{ key: "progress", level: "medium", reason: "Prototypes exist." }],
    };
    return { data: request.schema.parse(data), model: "fake-model" };
  }
}
let ai: FakeAi;

beforeAll(async () => {
  ctx = await setupTestApp({
    CLOUDINARY_CLOUD_NAME: "makershub-test",
    CLOUDINARY_API_KEY: "k",
    CLOUDINARY_API_SECRET: "s",
  });
  tools = await loadTestTools();
  admin = await loginAdmin(ctx);
});
beforeEach(() => {
  ai = new FakeAi();
  tools.setAiProviderForTests(ai);
  tools.clearOutbox();
});
afterEach(() => {
  tools.setAiProviderForTests(undefined);
  setClockForTests(null);
});
afterAll(async () => {
  await ctx.close();
});

describe("submitting", () => {
  it("needs a logged-in member and names the first missing field", async () => {
    const anonymous = await ctx.api
      .post("/api/applications")
      .send({ track: "idea", answers: ideaAnswers(), consent: true });
    expect(anonymous.status).toBe(401);

    const { agent } = await registerMember(ctx);
    const missing = await agent
      .post("/api/applications")
      .send({ track: "idea", answers: ideaAnswers({ ideaBasics: { title: "" } }), consent: true });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toBe('"Idea title" is required');
  });

  it("takes the applicant from the account, numbers it and tells the admin", async () => {
    const student = await registerMember(ctx, "student", { name: "Ravi Kumar" });
    const res = await student.agent
      .post("/api/applications")
      .send({ track: "idea", answers: ideaAnswers(), consent: true });
    expect(res.status).toBe(201);
    expect(res.body.application).toMatchObject({ status: "submitted", ventureName: "Compostly", canEdit: true });
    expect(res.body.application.reference).toMatch(/^APP-\d{4}-\d{4}$/);
    expect(res.body.application).not.toHaveProperty("summary");

    const stored = await ctx.db
      .collection("startupapplications")
      .findOne({ reference: res.body.application.reference });
    expect(stored!.applicant).toMatchObject({ name: "Ravi Kumar", email: student.email, institution: "CMRIT" });
    const notice = await ctx.db.collection("notifications").findOne({ type: "application_submitted" });
    expect(notice!.title).toBe("New idea application: Compostly");
  });

  it("allows one application in progress at a time", async () => {
    const { agent } = await registerMember(ctx);
    const first = await submitIdea(agent);
    const second = await agent.post("/api/applications").send({ track: "idea", answers: ideaAnswers(), consent: true });
    expect(second.status).toBe(409);

    await agent.post(`/api/applications/${first.id}/withdraw`).send({ reason: "Changing direction" });
    expect(
      (await agent.post("/api/applications").send({ track: "idea", answers: ideaAnswers(), consent: true })).status,
    ).toBe(201);
  });

  it("keeps one application in progress even when two are sent at once", async () => {
    const { agent } = await registerMember(ctx);
    const body = { track: "idea", answers: ideaAnswers(), consent: true };
    const results = await Promise.all([
      agent.post("/api/applications").send(body),
      agent.post("/api/applications").send(body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("only accepts files uploaded through the form", async () => {
    const { agent } = await registerMember(ctx);
    const fetched = await agent.post("/api/applications").send({
      track: "idea",
      answers: ideaAnswers({
        ideaBasics: {
          ...ideaAnswers().ideaBasics,
          pitchDeck: "https://res.cloudinary.com/makershub-test/image/fetch/https://evil.example/x.pdf",
        },
      }),
      consent: true,
    });
    expect(fetched.body.message).toBe("Files must be uploaded through the form");
    const outside = await agent.post("/api/applications").send({
      track: "idea",
      answers: ideaAnswers({ ideaBasics: { ...ideaAnswers().ideaBasics, pitchDeck: "https://evil.example/x.pdf" } }),
      consent: true,
    });
    expect(outside.body.message).toBe("Files must be uploaded through the form");
    const own = await agent.post("/api/applications").send({
      track: "idea",
      answers: ideaAnswers({ ideaBasics: { ...ideaAnswers().ideaBasics, pitchDeck: FILE } }),
      consent: true,
    });
    expect(own.status).toBe(201);
  });
});

describe("AI summary", () => {
  it("summarises in the background without personal details, and cleans the sources", async () => {
    const { agent } = await registerMember(ctx, "visitor", { name: "Meera" });
    const application = await submitIdea(agent);

    let view = await admin.agent.get(`/api/applications/${application.id}`);
    expect(view.body.application.summary.status).toBe("pending");

    expect(await tools.runDueJobs()).toBeGreaterThanOrEqual(1);
    view = await admin.agent.get(`/api/applications/${application.id}`);
    expect(view.body.application.summary).toMatchObject({ status: "ready", model: "fake-model" });
    const summary = view.body.application.summary.summary;
    expect(summary.sections).toEqual([
      { key: "problem", points: [{ text: "Composting fails at home.", sources: ["ideaBasics.problemStatement"] }] },
    ]);

    const prompt = ai.requests.at(-1)!.prompt;
    expect(prompt).toContain("[ideaBasics.title] Idea title: Compostly");
    expect(prompt).not.toContain("linkedin");
    expect(prompt).not.toContain("Meera");
    expect(prompt).not.toContain("CMRIT / CSE");
  });

  it("does not ask again for unchanged answers, and marks a summary failed after three tries", async () => {
    ai.fail = true;
    const { agent } = await registerMember(ctx);
    const application = await submitIdea(agent);
    await tools.runDueJobs();
    // Retries wait 1, then 5 minutes.
    setClockForTests(new Date(Date.now() + 2 * 60_000));
    await tools.runDueJobs();
    setClockForTests(new Date(Date.now() + 10 * 60_000));
    await tools.runDueJobs();
    const view = await admin.agent.get(`/api/applications/${application.id}`);
    expect(view.body.application.summary).toMatchObject({
      status: "failed",
      error: "The summary could not be created.",
    });

    ai.fail = false;
    const retry = await admin.agent.post(`/api/applications/${application.id}/summary`);
    expect(retry.body.summary.status).toBe("pending");
    await tools.runDueJobs();
    expect((await admin.agent.get(`/api/applications/${application.id}`)).body.application.summary.status).toBe(
      "ready",
    );
  });

  it("says when AI is not set up", async () => {
    tools.setAiProviderForTests(null);
    const { agent } = await registerMember(ctx);
    const application = await submitIdea(agent);
    const view = await admin.agent.get(`/api/applications/${application.id}`);
    expect(view.body.application.summary.status).toBe("disabled");
  });
});

describe("review", () => {
  it("lets the applicant edit until the admin opens it", async () => {
    const { agent } = await registerMember(ctx);
    const application = await submitIdea(agent);
    const edited = await agent
      .put(`/api/applications/${application.id}`)
      .send({ answers: ideaAnswers({ ideaBasics: { ...ideaAnswers().ideaBasics, title: "Compostly 2" } }) });
    expect(edited.body.application.ventureName).toBe("Compostly 2");

    const opened = await admin.agent.post(`/api/applications/${application.id}/open`);
    expect(opened.body.application.status).toBe("in_review");
    const late = await agent.put(`/api/applications/${application.id}`).send({ answers: ideaAnswers() });
    expect(late.status).toBe(409);
    const mine = await agent.get("/api/applications/mine");
    expect(mine.body.applications[0]).toMatchObject({ status: "in_review", statusLabel: "In review", canEdit: false });
  });

  it("shows the applicant the message but never the internal note", async () => {
    const { agent } = await registerMember(ctx);
    const application = await submitIdea(agent);
    await admin.agent.post(`/api/applications/${application.id}/status`).send({
      status: "rejected",
      messageToApplicant: "Please validate with 20 users and apply again.",
      internalNote: "Weak team",
    });
    const own = await agent.get(`/api/applications/${application.id}`);
    const last = own.body.application.events.at(-1);
    expect(last).toMatchObject({
      status: "rejected",
      by: "Incubation centre",
      message: "Please validate with 20 users and apply again.",
    });
    expect(JSON.stringify(own.body)).not.toContain("Weak team");
    expect(own.body.application.statusLabel).toBe("Not selected");

    const again = await admin.agent.post(`/api/applications/${application.id}/status`).send({ status: "in_review" });
    expect(again.status).toBe(409);
  });

  it("schedules a meeting, sends the link and moves the application on", async () => {
    const applicant = await registerMember(ctx, "student", { name: "Kiran" });
    const application = await submitIdea(applicant.agent);
    const res = await admin.agent.post(`/api/applications/${application.id}/meetings`).send({
      title: "Discussion with the incubation team",
      scheduledAt: "2027-01-05T16:00:00+05:30",
      link: "https://meet.google.com/abc-defg-hij",
      participants: ["admin"],
    });
    expect(res.status).toBe(201);
    expect(res.body.application.status).toBe("meeting_scheduled");
    expect(res.body.meetings[0].participants.map((p: { role: string }) => p.role)).toEqual(["admin", "applicant"]);

    const email = tools.getOutbox().find((e) => e.to === applicant.email && e.subject.startsWith("Meeting"));
    expect(email!.subject).toContain("Meeting scheduled: Discussion with the incubation team");
    expect(email!.text).toContain("https://meet.google.com/abc-defg-hij");
    expect(email!.text).toContain("Tue, 5 Jan 2027");

    const own = await applicant.agent.get(`/api/applications/${application.id}`);
    expect(own.body.meetings).toHaveLength(1);
  });

  it("incubates: creates the startup, gives the founder a dashboard and emails them", async () => {
    const founder = await registerMember(ctx, "faculty", { name: "Dr. Kavya" });
    const application = await submitIdea(founder.agent, {
      roadmapVision: { goals3Months: "ignored for ideas" },
    });
    const res = await admin.agent
      .post(`/api/applications/${application.id}/incubate`)
      .send({ startupName: "Compostly Labs" });
    expect(res.status).toBe(201);
    expect(res.body.application).toMatchObject({ status: "incubated", startupSlug: "compostly-labs" });

    const mine = await founder.agent.get("/api/startups/mine");
    expect(mine.body.startups).toEqual([
      expect.objectContaining({ name: "Compostly Labs", viewerRole: "founder", founderTag: "Faculty · CMRIT" }),
    ]);
    const startup = await founder.agent.get(`/api/startups/${res.body.startup.slug}`);
    expect(startup.body.startup.profile).toMatchObject({
      name: "Compostly Labs",
      tagline: "A smart bin that tells you when compost is ready",
      problem: "Home composting fails because people cannot tell when the compost is ready.",
    });
    expect(tools.getOutbox().some((e) => e.to === founder.email && e.subject.includes("now incubated"))).toBe(true);

    const other = await registerMember(ctx);
    const racing = await submitIdea(other.agent);
    const both = await Promise.all([
      admin.agent.post(`/api/applications/${racing.id}/incubate`).send({}),
      admin.agent.post(`/api/applications/${racing.id}/incubate`).send({}),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await ctx.db.collection("startups").countDocuments({ applicationId: new ObjectId(racing.id) })).toBe(1);

    const twice = await admin.agent.post(`/api/applications/${application.id}/incubate`).send({});
    expect(twice.status).toBe(409);
    const again = await admin.agent
      .post(`/api/applications/${application.id}/incubate`)
      .send({ startupName: "Compostly Labs" });
    expect(again.status).toBe(409);
  });

  it("keeps applications private and lists them for the admin with counts", async () => {
    const owner = await registerMember(ctx);
    const other = await registerMember(ctx);
    const application = await submitIdea(owner.agent);
    expect((await other.agent.get(`/api/applications/${application.id}`)).status).toBe(404);
    expect((await owner.agent.get("/api/applications")).status).toBe(403);

    const list = await admin.agent.get("/api/applications?status=active&q=compost");
    expect(list.status).toBe(200);
    expect(list.body.applications.length).toBeGreaterThan(0);
    expect(list.body.statusCounts.submitted).toBeGreaterThan(0);
  });
});
