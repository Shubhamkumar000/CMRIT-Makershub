import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { incubatedStartup, loadTestTools, loginAdmin, registerMember, type TestTools } from "../../test/fixtures.js";
import { setupTestApp, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let tools: TestTools;
let admin: Awaited<ReturnType<typeof loginAdmin>>;

beforeAll(async () => {
  ctx = await setupTestApp();
  tools = await loadTestTools();
  tools.setAiProviderForTests(null);
  admin = await loginAdmin(ctx);
});
beforeEach(() => tools.clearOutbox());
afterAll(async () => {
  tools.setAiProviderForTests(undefined);
  await ctx.close();
});

// A startup with a founder, a team member and an accepted mentor.
async function startupWithMentor() {
  const { founder, startup } = await incubatedStartup(ctx, admin, { name: "Asha Rao" });
  const memberEmail = `member.${Date.now()}@example.com`;
  await founder.agent.post(`/api/startups/${startup.slug}/team/invites`).send({ email: memberEmail, role: "member" });
  const member = await registerMember(ctx, "visitor", { email: memberEmail, name: "Team Member" });
  const invite = (await member.agent.get("/api/startups/invites")).body.invites[0];
  await member.agent.post(`/api/startups/invites/${invite.id}/respond`).send({ accept: true });

  const mentorEmail = `mentor.${Date.now()}@cmrit.ac.in`;
  const mentor = (
    await admin.agent
      .post("/api/mentors")
      .send({ name: "Dr. Rao", email: mentorEmail, designation: "Professor", expertise: ["IoT"] })
  ).body.mentor;
  const request = await founder.agent
    .post(`/api/startups/${startup.slug}/mentorships`)
    .send({ mentorId: mentor.id, note: "Please guide us on our sensor design." });
  const faculty = await registerMember(ctx, "faculty", { email: mentorEmail, name: "Dr. Rao" });
  await faculty.agent.post(`/api/mentors/me/mentorships/${request.body.mentorship.id}/respond`).send({ accept: true });
  return { founder, member, faculty, startup };
}

describe("meeting rules", () => {
  it("refuses a time in the past, and stops someone who left the team adding to old meetings", async () => {
    const { founder, member, startup } = await startupWithMentor();
    const candidates = (await founder.agent.get(`/api/startups/${startup.slug}/meetings/candidates`)).body.candidates;
    const memberKey = candidates.find((c: { role: string }) => c.role === "member").key;
    const past = await founder.agent.post(`/api/startups/${startup.slug}/meetings`).send({
      title: "Old sync",
      scheduledAt: "2020-01-01T10:00:00+05:30",
      link: "https://zoom.us/j/1",
      participants: [memberKey],
    });
    expect(past.status).toBe(400);
    expect(past.body.message).toMatch(/future/);

    const meeting = (
      await founder.agent.post(`/api/startups/${startup.slug}/meetings`).send({
        title: "Team sync",
        scheduledAt: "2027-01-04T16:00:00+05:30",
        link: "https://zoom.us/j/2",
        participants: [memberKey],
      })
    ).body.meeting;
    expect((await member.agent.post(`/api/meetings/${meeting.id}/notes`).send({ body: "Ready" })).status).toBe(201);

    const userId = (await ctx.db.collection("users").findOne({ email: member.email }))!._id;
    await founder.agent.delete(`/api/startups/${startup.slug}/team/members/${userId}`);
    // Still readable, no longer writable.
    expect((await member.agent.get(`/api/meetings/${meeting.id}`)).status).toBe(200);
    expect((await member.agent.post(`/api/meetings/${meeting.id}/notes`).send({ body: "Me again" })).status).toBe(403);
  });
});

describe("startup meetings", () => {
  it("sends the link to the chosen people, and keeps notes tagged by role for them and the admin", async () => {
    const { founder, member, faculty, startup } = await startupWithMentor();
    const candidates = (await founder.agent.get(`/api/startups/${startup.slug}/meetings/candidates`)).body.candidates;
    expect(candidates.map((c: { name: string; role: string }) => `${c.role}:${c.name}`)).toEqual([
      "founder:Asha Rao",
      "member:Team Member",
      "mentor:Dr. Rao",
      "admin:Incubation centre",
    ]);
    const mentorKey = candidates.find((c: { role: string }) => c.role === "mentor").key;

    const created = await founder.agent.post(`/api/startups/${startup.slug}/meetings`).send({
      title: "Weekly mentor sync",
      scheduledAt: "2027-01-04T16:00:00+05:30",
      link: "https://zoom.us/j/123456789",
      participants: [mentorKey, "admin"],
    });
    expect(created.status).toBe(201);
    expect(created.body.meeting).toMatchObject({ kind: "mentor", link: "https://zoom.us/j/123456789" });
    expect(created.body.meeting.participants.map((p: { role: string }) => p.role).sort()).toEqual([
      "admin",
      "founder",
      "mentor",
    ]);

    const email = tools
      .getOutbox()
      .find((e) => e.to.startsWith("mentor.") && e.subject.startsWith("Meeting scheduled"));
    expect(email!.text).toContain("https://zoom.us/j/123456789");
    expect(
      await ctx.db.collection("notifications").findOne({ type: "meeting", title: { $regex: "Weekly mentor sync" } }),
    ).toBeTruthy();

    // Not invited: the team member doesn't see it. The admin always does.
    expect((await member.agent.get(`/api/startups/${startup.slug}/meetings`)).body.meetings).toHaveLength(0);
    expect((await member.agent.get(`/api/meetings/${created.body.meeting.id}`)).status).toBe(404);
    expect((await admin.agent.get(`/api/startups/${startup.slug}/meetings`)).body.meetings).toHaveLength(1);

    const id = created.body.meeting.id;
    await faculty.agent.post(`/api/meetings/${id}/notes`).send({ body: "Use a deep-sleep cycle to save power." });
    await founder.agent.post(`/api/meetings/${id}/notes`).send({ body: "Will try it this week." });
    const notes = (await admin.agent.post(`/api/meetings/${id}/notes`).send({ body: "Book the lab for testing." })).body
      .meeting.notes;
    expect(notes.map((n: { author: { role: string }; body: string }) => `${n.author.role}: ${n.body}`)).toEqual([
      "mentor: Use a deep-sleep cycle to save power.",
      "founder: Will try it this week.",
      "admin: Book the lab for testing.",
    ]);

    // Only the person who scheduled it (or the admin) can change it; changes are sent again.
    expect((await faculty.agent.patch(`/api/meetings/${id}`).send({ link: "https://meet.google.com/x" })).status).toBe(
      404,
    );
    tools.clearOutbox();
    const moved = await founder.agent.patch(`/api/meetings/${id}`).send({ link: "https://meet.google.com/new-link" });
    expect(moved.body.meeting.link).toBe("https://meet.google.com/new-link");
    expect(tools.getOutbox().some((e) => e.subject.startsWith("Meeting updated") && e.text.includes("new-link"))).toBe(
      true,
    );
    const cancelled = await founder.agent.patch(`/api/meetings/${id}`).send({ status: "cancelled" });
    expect(cancelled.body.meeting).toMatchObject({
      status: "cancelled",
      link: "https://meet.google.com/new-link",
      kind: "mentor",
    });
  });

  it("only invites people connected to the startup", async () => {
    const { founder, startup } = await incubatedStartup(ctx, admin);
    const outsider = await registerMember(ctx);
    const res = await founder.agent.post(`/api/startups/${startup.slug}/meetings`).send({
      title: "Sync",
      scheduledAt: "2027-01-04T16:00:00+05:30",
      participants: [outsider.user.id],
    });
    expect(res.body.message).toBe("Choose participants from the list");
    const alone = await founder.agent.post(`/api/startups/${startup.slug}/meetings`).send({
      title: "Sync",
      scheduledAt: "2027-01-04T16:00:00+05:30",
      participants: [(await founder.agent.get("/api/auth/me")).body.user?.id ?? "x"],
    });
    expect(alone.status).toBe(400);
  });
});
