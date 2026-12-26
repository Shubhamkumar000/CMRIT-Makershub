import { ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  loadTestTools,
  loginAdmin,
  registerMember,
  validMsmeApplication,
  type TestTools,
} from "../../test/fixtures.js";
import { setupTestApp, type Agent, type TestContext } from "../../test/harness.js";

let ctx: TestContext;
let tools: TestTools;
let admin: Agent;

beforeAll(async () => {
  ctx = await setupTestApp();
  tools = await loadTestTools();
  admin = (await loginAdmin(ctx)).agent;
});
beforeEach(() => tools.clearOutbox());
afterAll(async () => {
  await ctx.close();
});

const tokenFromEmail = (to: string) => {
  const email = [...tools.getOutbox()].reverse().find((e) => e.to === to && e.subject.startsWith("Welcome aboard"));
  return email?.text.match(/token=([a-f0-9]{64})/)?.[1] ?? "";
};

async function onboarded(overrides: Record<string, unknown> = {}) {
  const body = validMsmeApplication(overrides);
  const sent = await ctx.api.post("/api/msme/applications").send(body);
  if (sent.status !== 201) throw new Error(JSON.stringify(sent.body));
  const list = await admin.get(`/api/msme/applications?q=${encodeURIComponent(body.udyamNumber)}`);
  const id = list.body.applications[0].id;
  const res = await admin
    .post(`/api/msme/applications/${id}/actions`)
    .send({ action: "onboard", message: "See you on Monday!" });
  return { body, id, application: res.body.application, token: tokenFromEmail(body.email) };
}

describe("connecting a business", () => {
  it("takes the form without an account, checks formats and tells the admin and the business", async () => {
    const body = validMsmeApplication({ udyamNumber: " udyam-kr-03-0012345 ", website: "shankar.in" });
    const res = await ctx.api.post("/api/msme/applications").send(body);
    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^MSME-\d{4}-\d{4}$/);
    const stored = await ctx.db.collection("msmeapplications").findOne({ reference: res.body.reference });
    expect(stored).toMatchObject({ udyamNumber: "UDYAM-KR-03-0012345", website: "https://shankar.in", status: "new" });
    expect(tools.getOutbox().some((e) => e.to === body.email && e.subject.includes("We received your request"))).toBe(
      true,
    );
    expect(await ctx.db.collection("notifications").findOne({ type: "msme_application" })).toBeTruthy();

    // The same business again is caught.
    const again = await ctx.api
      .post("/api/msme/applications")
      .send(validMsmeApplication({ udyamNumber: body.udyamNumber }));
    expect(again.status).toBe(409);
  });

  it("explains format problems", async () => {
    const bad = await ctx.api.post("/api/msme/applications").send(validMsmeApplication({ udyamNumber: "12345" }));
    expect(bad.body.message).toBe("Enter the Udyam number as on the certificate, e.g. UDYAM-KR-03-0012345");
    const gst = await ctx.api.post("/api/msme/applications").send(validMsmeApplication({ gstin: "29ABC" }));
    expect(gst.body.message).toBe("Enter a valid 15-character GSTIN");
    const bot = await ctx.api.post("/api/msme/applications").send(validMsmeApplication({ company: "spam" }));
    expect(bot.status).toBe(400);
  });
});

describe("onboarding and joining", () => {
  it("emails an invitation; the link creates the account, logs in and opens the business dashboard", async () => {
    const { body, application, token } = await onboarded();
    expect(application).toMatchObject({ status: "onboarded", inviteAccepted: false });
    expect(token).toHaveLength(64);

    const info = await ctx.api.get(`/api/msme/join/${token}`);
    expect(info.body.invite).toMatchObject({
      businessName: "Shankar Precision Works",
      email: body.email,
      accountExists: false,
    });

    const agent = ctx.agent();
    const joined = await agent.post("/api/msme/join").send({ token, name: "Ravi Shankar", password: "Partner123" });
    expect(joined.status).toBe(201);
    expect(joined.body.user).toMatchObject({ email: body.email, emailVerified: true, roles: ["msme"] });
    const mine = await agent.get("/api/msme/businesses/mine");
    expect(mine.body.businesses[0]).toMatchObject({
      businessName: "Shankar Precision Works",
      status: "active",
      ownerJoined: true,
    });

    // The link works once, and the normal login works afterwards.
    const reused = await ctx.api.get(`/api/msme/join/${token}`);
    expect(reused.status).toBe(409);
    expect(reused.body.message).toMatch(/already been used/);
    const login = await ctx.agent().post("/api/auth/login").send({ email: body.email, password: "Partner123" });
    expect(login.status).toBe(200);
  });

  it("lets someone who already has an account accept with it, and nobody else", async () => {
    const member = await registerMember(ctx, "visitor");
    const { token } = await onboarded({ email: member.email });
    const info = await ctx.api.get(`/api/msme/join/${token}`);
    expect(info.body.invite.accountExists).toBe(true);
    expect((await ctx.api.post("/api/msme/join").send({ token, name: "X", password: "Partner123" })).status).toBe(409);

    const stranger = await registerMember(ctx, "visitor");
    expect((await stranger.agent.post("/api/msme/join/claim").send({ token })).status).toBe(403);
    const claimed = await member.agent.post("/api/msme/join/claim").send({ token });
    expect(claimed.body.businessId).toBeTruthy();
    expect((await member.agent.get(`/api/msme/businesses/${claimed.body.businessId}`)).status).toBe(200);
    expect((await stranger.agent.get(`/api/msme/businesses/${claimed.body.businessId}`)).status).toBe(404);
  });

  it("declines with an optional email and never onboards twice", async () => {
    const body = validMsmeApplication();
    await ctx.api.post("/api/msme/applications").send(body);
    const id = (await admin.get(`/api/msme/applications?q=${body.udyamNumber}`)).body.applications[0].id;
    const declined = await admin
      .post(`/api/msme/applications/${id}/actions`)
      .send({ action: "decline", message: "We are not able to support this right now.", note: "Outside our focus" });
    expect(declined.body.application.status).toBe("declined");
    expect(
      tools.getOutbox().find((e) => e.to === body.email && e.subject.startsWith("About your request"))!.text,
    ).toContain("not able to support");
    expect((await admin.post(`/api/msme/applications/${id}/actions`).send({ action: "onboard" })).status).toBe(409);

    const other = validMsmeApplication();
    await ctx.api.post("/api/msme/applications").send(other);
    const otherId = (await admin.get(`/api/msme/applications?q=${other.udyamNumber}`)).body.applications[0].id;
    const both = await Promise.all([
      admin.post(`/api/msme/applications/${otherId}/actions`).send({ action: "onboard" }),
      admin.post(`/api/msme/applications/${otherId}/actions`).send({ action: "onboard" }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await ctx.db.collection("msmes").countDocuments({ udyamNumber: other.udyamNumber })).toBe(1);
  });
});

describe("onboarding safeguards", () => {
  const submitted = async (overrides: Record<string, unknown> = {}) => {
    const body = validMsmeApplication(overrides);
    const res = await ctx.api.post("/api/msme/applications").send(body);
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    const id = (await admin.get(`/api/msme/applications?q=${body.udyamNumber}`)).body.applications[0].id as string;
    return { body, id, reference: res.body.reference as string };
  };
  const onboard = (id: string) => admin.post(`/api/msme/applications/${id}/actions`).send({ action: "onboard" });

  it("never creates a second business for the same Udyam number", async () => {
    const { body } = await onboarded();
    // An older request for the same business, carried over from the previous system.
    const { id } = await submitted();
    await ctx.db
      .collection("msmeapplications")
      .updateOne({ _id: new ObjectId(id) }, { $set: { udyamNumber: body.udyamNumber } });
    const res = await onboard(id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already a partner/);
    expect((await admin.get(`/api/msme/applications/${id}`)).body.application.status).toBe("new");
    expect(await ctx.db.collection("msmes").countDocuments({ udyamNumber: body.udyamNumber })).toBe(1);
  });

  it("puts the request back when the business can't be created, so the admin can try again", async () => {
    const { id, reference } = await submitted();
    await ctx.db
      .collection("msmes")
      .createIndex(
        { reference: 1 },
        { unique: true, name: "test_reference", partialFilterExpression: { reference: { $type: "string" } } },
      );
    await ctx.db.collection("msmes").insertOne({ reference, businessName: "Blocker" });
    expect((await onboard(id)).status).toBe(409);
    expect((await admin.get(`/api/msme/applications/${id}`)).body.application.status).toBe("new");

    await ctx.db.collection("msmes").deleteOne({ businessName: "Blocker" });
    await ctx.db.collection("msmes").dropIndex("test_reference");
    expect((await onboard(id)).body.application).toMatchObject({ status: "onboarded" });
  });

  it("keeps the account a business already had: no invitation link, and nobody can take it over", async () => {
    const member = await registerMember(ctx, "visitor");
    const { body, id } = await submitted();
    const userId = (await ctx.db.collection("users").findOne({ email: member.email }))!._id;
    await ctx.db.collection("msmeapplications").updateOne({ _id: new ObjectId(id) }, { $set: { userId } });
    const res = await onboard(id);
    expect(res.body.application).toMatchObject({ status: "onboarded", inviteAccepted: true });
    expect(tokenFromEmail(body.email)).toBe("");
    const welcome = tools.getOutbox().find((e) => e.to === body.email && e.subject.startsWith("Welcome aboard"));
    expect(welcome!.text).toContain("Log in with your existing account");
    expect(await ctx.db.collection("msmes").findOne({ udyamNumber: body.udyamNumber })).toMatchObject({
      ownerId: userId,
    });
    const resend = await admin.post(`/api/msme/applications/${id}/actions`).send({ action: "resend_invite" });
    expect(resend.status).toBe(409);
  });

  it("a decline saved from an older copy can't undo an onboarding", async () => {
    const { id } = await submitted();
    const results = await Promise.all([
      onboard(id),
      admin.post(`/api/msme/applications/${id}/actions`).send({ action: "decline", message: "", note: "" }),
    ]);
    const status = (await admin.get(`/api/msme/applications/${id}`)).body.application.status;
    const businesses = await ctx.db.collection("msmes").countDocuments({ applicationId: new ObjectId(id) });
    // Whichever wins, the request and the businesses agree.
    expect(businesses).toBe(status === "onboarded" ? 1 : 0);
    expect(results.some((r) => r.status === 200)).toBe(true);
  });
});

describe("the business dashboard", () => {
  it("handles support requests, approvals, what was provided, messages and meetings", async () => {
    const { body, token } = await onboarded();
    const owner = ctx.agent();
    const joined = await owner.post("/api/msme/join").send({ token, name: "Ravi", password: "Partner123" });
    const id = joined.body.businessId;

    const request = await owner.post(`/api/msme/businesses/${id}/requests`).send({
      category: "Lab & equipment access",
      title: "3D print a fixture",
      description: "We need about 6 hours on the 3D printer next week for a fixture prototype.",
      priority: "high",
    });
    expect(request.status).toBe(201);
    expect(
      await ctx.db.collection("notifications").findOne({ type: "support_request", title: { $regex: "3D print" } }),
    ).toBeTruthy();
    // Only the admin approves.
    expect(
      (await owner.patch(`/api/msme/businesses/${id}/requests/${request.body.request.id}`).send({ status: "approved" }))
        .status,
    ).toBe(403);
    const approved = await admin
      .patch(`/api/msme/businesses/${id}/requests/${request.body.request.id}`)
      .send({ status: "completed", provided: "6 hours on the Prusa MK4, 12 Jan", message: "All done!" });
    expect(approved.body.request).toMatchObject({ status: "completed", provided: "6 hours on the Prusa MK4, 12 Jan" });
    const waiting = await admin.get("/api/msme/support-requests?status=open");
    expect(waiting.body.requests.some((r: { id: string }) => r.id === request.body.request.id)).toBe(false);

    await owner.post(`/api/msme/businesses/${id}/messages`).send({ body: "Thank you!" });
    expect((await admin.get(`/api/msme/businesses/${id}`)).body.business.unreadMessages).toBe(1);
    expect((await admin.get(`/api/msme/businesses/${id}/messages`)).body.messages[0]).toMatchObject({
      side: "business",
      body: "Thank you!",
    });

    const meeting = await admin.post(`/api/msme/businesses/${id}/meetings`).send({
      title: "Kick-off",
      scheduledAt: "2027-01-20T11:00:00+05:30",
      link: "https://meet.google.com/abc-defg-hij",
      participants: ["admin"],
    });
    expect(meeting.body.meeting.participants.map((p: { role: string }) => p.role)).toEqual(["admin", "partner"]);
    expect(tools.getOutbox().some((e) => e.to === body.email && e.subject.startsWith("Meeting scheduled"))).toBe(true);
    expect((await owner.get(`/api/msme/businesses/${id}/meetings`)).body.meetings).toHaveLength(1);

    // The owner edits details but not the name or Udyam number.
    const edited = await owner
      .patch(`/api/msme/businesses/${id}`)
      .send({ employees: "51–250", businessName: "Hacked" });
    expect(edited.body.business).toMatchObject({ employees: "51–250", businessName: "Shankar Precision Works" });
  });

  it("is read-only for the business once the partnership is closed", async () => {
    const { token } = await onboarded();
    const owner = ctx.agent();
    const id = (await owner.post("/api/msme/join").send({ token, name: "Ravi", password: "Partner123" })).body
      .businessId;
    expect((await owner.post(`/api/msme/businesses/${id}/messages`).send({ body: "Hello" })).status).toBe(201);
    await admin.patch(`/api/msme/businesses/${id}`).send({ status: "closed" });
    expect((await owner.post(`/api/msme/businesses/${id}/messages`).send({ body: "Still there?" })).status).toBe(403);
    expect((await admin.post(`/api/msme/businesses/${id}/messages`).send({ body: "Closing note" })).status).toBe(201);
  });
});
