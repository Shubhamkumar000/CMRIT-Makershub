import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { incubatedStartup, loadTestTools, loginAdmin, registerMember, type TestTools } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";
import type { AiProvider, StructuredRequest } from "../ai/ai.provider.js";

let ctx: TestContext;
let tools: TestTools;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

beforeAll(async () => {
  ctx = await setupTestApp();
  tools = await loadTestTools();
  admin = await loginAdmin(ctx);
});
beforeEach(() => {
  tools.setAiProviderForTests(null);
  tools.clearOutbox();
});
afterEach(() => tools.setAiProviderForTests(undefined));
afterAll(async () => {
  await ctx.close();
});

let counter = 0;
async function addMentor(overrides: Record<string, unknown> = {}) {
  counter += 1;
  const res = await admin.agent.post("/api/mentors").send({
    name: `Dr. Mentor ${counter}`,
    email: `mentor${counter}.${Date.now()}@cmrit.ac.in`,
    designation: "Associate Professor",
    department: "ECE",
    expertise: ["IoT", "Embedded systems"],
    bio: "Works on low-power sensor networks for agriculture.",
    capacity: 2,
    ...overrides,
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.mentor as { id: string; name: string; email: string };
}

describe("the mentor list", () => {
  it("is managed by the admin and hidden from everyone but incubated teams", async () => {
    const someone = await registerMember(ctx);
    expect((await someone.agent.post("/api/mentors").send({})).status).toBe(403);
    const mentor = await addMentor();
    expect(
      (
        await admin.agent
          .post("/api/mentors")
          .send({ name: "Copy", email: mentor.email, designation: "Prof", expertise: ["IoT"] })
      ).status,
    ).toBe(409);

    const { founder, startup } = await incubatedStartup(ctx, admin);
    const list = await founder.agent.get(`/api/startups/${startup.slug}/mentors`);
    const shown = list.body.mentors.find((m: { id: string }) => m.id === mentor.id);
    expect(shown).toMatchObject({ name: mentor.name, hasSpace: true });
    expect(shown).not.toHaveProperty("email");

    // Changing one thing (archiving) leaves everything else as it was.
    const archived = await admin.agent.patch(`/api/mentors/${mentor.id}`).send({ archived: true });
    expect(archived.body.mentor).toMatchObject({
      archived: true,
      capacity: 2,
      bio: "Works on low-power sensor networks for agriculture.",
    });
    expect((await someone.agent.get(`/api/startups/${startup.slug}/mentors`)).status).toBe(404);
  });
});

describe("matching", () => {
  it("matches on expertise without AI, then uses the AI's picks once ready", async () => {
    const iot = await addMentor({ expertise: ["IoT", "Agritech"] });
    const finance = await addMentor({ expertise: ["Finance & fundraising"], bio: "Banking" });
    const { founder, startup } = await incubatedStartup(ctx, admin);
    await founder.agent.put(`/api/startups/${startup.slug}/profile`).send({
      name: "Compostly",
      tagline: "IoT compost bin",
      about: "IoT sensors for agritech composting at home.",
    });
    const basic = await founder.agent.get(`/api/startups/${startup.slug}/mentors/matches`);
    expect(basic.body).toMatchObject({ status: "basic", source: "basic" });
    expect(basic.body.matches[0].mentorId).toBe(iot.id);
    expect(basic.body.matches[0].reason).toContain("IoT");

    const requests: StructuredRequest<unknown>[] = [];
    const fake: AiProvider = {
      name: "fake",
      async generate<T>(request: StructuredRequest<T>) {
        requests.push(request as StructuredRequest<unknown>);
        const data = {
          matches: [
            { mentorId: finance.id, score: 140, reason: "Can help you raise money." },
            { mentorId: "unknown", score: 50, reason: "x" },
          ],
        };
        return { data: request.schema.parse(data), model: "fake" };
      },
    };
    tools.setAiProviderForTests(fake);
    expect((await founder.agent.get(`/api/startups/${startup.slug}/mentors/matches`)).body.status).toBe("pending");
    await tools.runDueJobs();
    const ai = await founder.agent.get(`/api/startups/${startup.slug}/mentors/matches`);
    expect(ai.body).toMatchObject({ status: "ready", source: "ai" });
    expect(ai.body.matches).toEqual([
      expect.objectContaining({ mentorId: finance.id, score: 100, reason: "Can help you raise money." }),
    ]);
    expect(requests[0]!.prompt).toContain(`[${iot.id}]`);
  });
});

describe("what the founders want from a mentor", () => {
  it("puts the mentors who offer it first", async () => {
    const finance = await addMentor({ expertise: ["Fundraising", "Startup finance"], bio: "Angel investor" });
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const saved = await founder.agent
      .put(`/api/startups/${startup.slug}/mentor-needs`)
      .send({ mentorNeeds: "We need help preparing for investors and our seed round" });
    expect(saved.body.startup.mentorNeeds).toMatch(/investors/);
    const matches = await founder.agent.get(`/api/startups/${startup.slug}/mentors/matches`);
    // Other finance mentors from earlier tests may tie with it; it must be among the top suggestions.
    const top = matches.body.matches[0].score;
    const mine = matches.body.matches.find((m: { mentorId: string }) => m.mentorId === finance.id);
    expect(mine).toMatchObject({ score: top });
    expect(mine.reason).toMatch(/which you asked for/);
  });
});

describe("archiving a mentor", () => {
  it("ends their mentorships and closes open requests to them, with notices", async () => {
    const mentor = await addMentor({ capacity: 3 });
    const note = "We are building IoT compost bins and need help with low-power sensors.";
    const first = await incubatedStartup(ctx, admin);
    const second = await incubatedStartup(ctx, admin);
    const accepted = await first.founder.agent
      .post(`/api/startups/${first.startup.slug}/mentorships`)
      .send({ mentorId: mentor.id, note });
    await second.founder.agent
      .post(`/api/startups/${second.startup.slug}/mentorships`)
      .send({ mentorId: mentor.id, note });
    const faculty = await registerMember(ctx, "faculty", { email: mentor.email, name: mentor.name });
    await faculty.agent
      .post(`/api/mentors/me/mentorships/${accepted.body.mentorship.id}/respond`)
      .send({ accept: true });

    await admin.agent.patch(`/api/mentors/${mentor.id}`).send({ archived: true });
    const states = async (slug: string, agent: typeof first.founder.agent) =>
      (await agent.get(`/api/startups/${slug}/mentorships`)).body.mentorships.map((m: { state: string }) => m.state);
    expect(await states(first.startup.slug, first.founder.agent)).toEqual(["ended"]);
    expect(await states(second.startup.slug, second.founder.agent)).toEqual(["declined"]);
    expect((await faculty.agent.get(`/api/startups/${first.startup.slug}`)).status).toBe(404);
  });
});

describe("requests", () => {
  it("emails the mentor, who accepts from their own account and then sees the startup", async () => {
    const mentor = await addMentor();
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const short = await founder.agent
      .post(`/api/startups/${startup.slug}/mentorships`)
      .send({ mentorId: mentor.id, note: "Hi" });
    expect(short.status).toBe(400);
    const note = "We are building IoT compost bins and need help with low-power sensors.";
    const sent = await founder.agent
      .post(`/api/startups/${startup.slug}/mentorships`)
      .send({ mentorId: mentor.id, note });
    expect(sent.status).toBe(201);
    expect(
      (await founder.agent.post(`/api/startups/${startup.slug}/mentorships`).send({ mentorId: mentor.id, note }))
        .status,
    ).toBe(409);
    const email = tools.getOutbox().find((e) => e.to === mentor.email);
    expect(email!.subject).toContain("would like you as their mentor");
    expect(email!.text).toContain("register as faculty with this email");

    // The mentor registers with the listed email and finds the request with the startup's details.
    const faculty = await registerMember(ctx, "faculty", { email: mentor.email, name: mentor.name });
    const mine = await faculty.agent.get("/api/mentors/me");
    expect(mine.body.mentor.name).toBe(mentor.name);
    expect(mine.body.mentorships[0]).toMatchObject({
      state: "requested",
      note,
      details: expect.objectContaining({ name: "Compostly", founderName: "Asha Rao" }),
    });
    const stranger = await registerMember(ctx, "faculty");
    expect(
      (
        await stranger.agent
          .post(`/api/mentors/me/mentorships/${sent.body.mentorship.id}/respond`)
          .send({ accept: true })
      ).status,
    ).toBe(403);

    const accepted = await faculty.agent
      .post(`/api/mentors/me/mentorships/${sent.body.mentorship.id}/respond`)
      .send({ accept: true, note: "Happy to help" });
    expect(accepted.body.mentorship.state).toBe("accepted");
    const view = await faculty.agent.get(`/api/startups/${startup.slug}`);
    expect(view.body.startup).toMatchObject({ viewerRole: "mentor", mentorCount: 1 });
    expect((await faculty.agent.get(`/api/startups/${startup.slug}/budget`)).status).toBe(403);
    expect((await faculty.agent.get(`/api/startups/${startup.slug}/messages`)).status).toBe(403);
    expect((await faculty.agent.get("/api/startups/mine")).body.startups[0].viewerRole).toBe("mentor");
    expect((await founder.agent.get(`/api/startups/${startup.slug}/mentorships`)).body.mentorships[0].state).toBe(
      "accepted",
    );

    // Ending it removes the mentor's access.
    await faculty.agent
      .post(`/api/mentors/me/mentorships/${sent.body.mentorship.id}/end`)
      .send({ reason: "Sabbatical" });
    expect((await faculty.agent.get(`/api/startups/${startup.slug}`)).status).toBe(404);
  });

  it("respects the mentor's capacity and limits open requests", async () => {
    const busy = await addMentor({ capacity: 1 });
    const faculty = await registerMember(ctx, "faculty", { email: busy.email });
    const first = await incubatedStartup(ctx, admin);
    const second = await incubatedStartup(ctx, admin);
    const note = "We would really value your guidance on our product.";
    const a = await first.founder.agent
      .post(`/api/startups/${first.startup.slug}/mentorships`)
      .send({ mentorId: busy.id, note });
    const b = await second.founder.agent
      .post(`/api/startups/${second.startup.slug}/mentorships`)
      .send({ mentorId: busy.id, note });
    await faculty.agent.post(`/api/mentors/me/mentorships/${a.body.mentorship.id}/respond`).send({ accept: true });
    const full = await faculty.agent
      .post(`/api/mentors/me/mentorships/${b.body.mentorship.id}/respond`)
      .send({ accept: true });
    expect(full.status).toBe(409);
    const third = await incubatedStartup(ctx, admin);
    expect(
      (
        await third.founder.agent
          .post(`/api/startups/${third.startup.slug}/mentorships`)
          .send({ mentorId: busy.id, note })
      ).status,
    ).toBe(409);

    const others = await Promise.all([addMentor(), addMentor(), addMentor(), addMentor()]);
    for (const mentor of others.slice(0, 3)) {
      expect(
        (
          await third.founder.agent
            .post(`/api/startups/${third.startup.slug}/mentorships`)
            .send({ mentorId: mentor.id, note })
        ).status,
      ).toBe(201);
    }
    const tooMany = await third.founder.agent
      .post(`/api/startups/${third.startup.slug}/mentorships`)
      .send({ mentorId: others[3]!.id, note });
    expect(tooMany.body.message).toBe("You can have at most 3 requests waiting for an answer at a time");
  });
});
