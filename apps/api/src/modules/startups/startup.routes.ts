import {
  adminCreateStartupSchema,
  adminNotesSchema,
  mentorNeedsSchema,
  listedFoundersUpdateSchema,
  adminStartupsQuerySchema,
  adminStartupStatusSchema,
  budgetEntrySchema,
  commentSchema,
  connectRequestSchema,
  connectStatusSchema,
  createMeetingSchema,
  discontinueDecisionSchema,
  discontinueRequestSchema,
  endMentorshipSchema,
  feedModerationSchema,
  feedQuerySchema,
  feedVisibilitySchema,
  inviteMemberSchema,
  mentorRequestSchema,
  messageSchema,
  milestoneSchema,
  progressUpdateSchema,
  startupProfileSchema,
  updateMemberSchema,
  UPDATE_TYPES,
  isOneOf,
  type AdminStartupsQuery,
  type ConnectStatus,
  type StartupViewerRole,
} from "@makershub/shared";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authenticate, currentUser, requireAdmin, requireMember } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as meetings from "../meetings/meeting.service.js";
import * as mentors from "../mentors/mentor.service.js";
import * as feed from "./feed.service.js";
import * as progress from "./progress.service.js";
import { accessStartup, EVERYONE, FOUNDERS, TEAM, TEAM_AND_ADMIN, type StartupAccess } from "./startup.access.js";
import * as startups from "./startup.service.js";
import * as team from "./team.service.js";

export const startupRouter = Router();

type Params = { ref: string; id: string };
type Handler = (access: StartupAccess, req: Request<Params>, res: Response) => Promise<unknown>;

// Loads the startup in :ref and checks the viewer's role before running the handler.
const on = (allowed: StartupViewerRole[], handler: Handler) => async (req: Request<Params>, res: Response) => {
  const access = await accessStartup(currentUser(req), req.params.ref, allowed);
  await handler(access, req, res);
};

const ADMIN_ONLY: StartupViewerRole[] = ["admin"];
const FOUNDER_AND_ADMIN: StartupViewerRole[] = ["founder", "admin"];
const FOUNDERS_AND_ADMIN: StartupViewerRole[] = [...FOUNDERS, "admin"];

// --- Public feed --------------------------------------------------------------------------------------------------

startupRouter.get("/feed", validateQuery(feedQuerySchema), async (req, res) => {
  res.json(await feed.getFeed(req.query as z.output<typeof feedQuerySchema>));
});
startupRouter.get("/public/:ref", async (req: Request<Params>, res) => {
  res.json({ startup: await feed.getPublicStartup(req.params.ref) });
});
startupRouter.post(
  "/public/:ref/connect",
  authenticate,
  requireMember,
  validateBody(connectRequestSchema),
  async (req: Request<Params>, res) => {
    await feed.sendConnectRequest(currentUser(req), req.params.ref, req.body);
    res.status(201).json({ message: "Message sent to the founder" });
  },
);

// --- The signed-in account ----------------------------------------------------------------------------------------

startupRouter.get("/mine", authenticate, async (req, res) => {
  res.json({ startups: await startups.listMyStartups(currentUser(req)) });
});
startupRouter.get("/invites", authenticate, async (req, res) => {
  res.json({ invites: await team.listMyInvites(currentUser(req)) });
});
startupRouter.post(
  "/invites/:id/respond",
  authenticate,
  validateBody(z.object({ accept: z.boolean({ error: "Accept or decline" }) })),
  async (req: Request<Params>, res) => {
    const result = await team.respondToInvite(currentUser(req), req.params.id, req.body.accept);
    res.json({ message: req.body.accept ? "Welcome to the team" : "Invite declined", ...result });
  },
);

// --- Admin --------------------------------------------------------------------------------------------------------

startupRouter.get("/", authenticate, requireAdmin, validateQuery(adminStartupsQuerySchema), async (req, res) => {
  res.json(await startups.listStartupsForAdmin(req.query as unknown as AdminStartupsQuery));
});
startupRouter.post("/", authenticate, requireAdmin, validateBody(adminCreateStartupSchema), async (req, res) => {
  // Check the founder's email first, so a refused invite doesn't leave a half-added startup behind.
  if (req.body.founderEmail) await team.assertCanJoinTeams(req.body.founderEmail);
  const startup = await startups.createStartupAsAdmin(req.body);
  const access = { startup, role: "admin" as const, user: currentUser(req) };
  // Invite the founder to the dashboard straight away when an email was given.
  if (req.body.founderEmail)
    await team.inviteMember(access, { email: req.body.founderEmail, role: "founder", title: "" });
  res.status(201).json({ message: "Startup added", startup: await startups.getStartupView(access) });
});
startupRouter.put(
  "/:ref/listed-founders",
  authenticate,
  validateBody(listedFoundersUpdateSchema),
  on(ADMIN_ONLY, async (access, req, res) => {
    res.json({ startup: await startups.setListedFounders(access, req.body.founders) });
  }),
);
startupRouter.put(
  "/:ref/mentor-needs",
  authenticate,
  validateBody(mentorNeedsSchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.json({ startup: await startups.setMentorNeeds(access, req.body.mentorNeeds) });
  }),
);
startupRouter.put(
  "/:ref/admin-notes",
  authenticate,
  validateBody(adminNotesSchema),
  on(ADMIN_ONLY, async (access, req, res) => {
    res.json({ startup: await startups.setAdminNotes(access, req.body.adminNotes) });
  }),
);
startupRouter.post(
  "/:ref/status",
  authenticate,
  validateBody(adminStartupStatusSchema),
  on(ADMIN_ONLY, async (access, req, res) => {
    res.json({
      message: "Status updated",
      startup: await startups.setStatusAsAdmin(access, req.body.status, req.body.reason),
    });
  }),
);
startupRouter.post(
  "/:ref/discontinue-request/decision",
  authenticate,
  validateBody(discontinueDecisionSchema),
  on(ADMIN_ONLY, async (access, req, res) => {
    res.json({ startup: await startups.decideDiscontinue(access, req.body.approve, req.body.note) });
  }),
);
startupRouter.post(
  "/:ref/feed/moderate",
  authenticate,
  validateBody(feedModerationSchema),
  on(ADMIN_ONLY, async (access, req, res) => {
    res.json({ startup: await feed.moderateFeed(access, req.body) });
  }),
);

// --- Dashboard ----------------------------------------------------------------------------------------------------

startupRouter.get(
  "/:ref",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json({ startup: await startups.getStartupView(access) });
  }),
);

// Public profile and feed.
startupRouter.put(
  "/:ref/profile",
  authenticate,
  validateBody(startupProfileSchema),
  on(FOUNDERS_AND_ADMIN, async (access, req, res) => {
    res.json({ message: "Profile saved", startup: await feed.updateProfile(access, req.body) });
  }),
);
startupRouter.post(
  "/:ref/feed/submit",
  authenticate,
  on(FOUNDERS, async (access, _req, res) => {
    res.json({ message: "Sent for approval", startup: await feed.submitForApproval(access) });
  }),
);
startupRouter.post(
  "/:ref/feed/visibility",
  authenticate,
  validateBody(feedVisibilitySchema),
  on(FOUNDERS, async (access, req, res) => {
    res.json({ startup: await feed.setFounderVisibility(access, req.body.visible) });
  }),
);

// Team.
startupRouter.get(
  "/:ref/team",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json(await team.getTeam(access));
  }),
);
startupRouter.post(
  "/:ref/team/invites",
  authenticate,
  validateBody(inviteMemberSchema),
  on(FOUNDER_AND_ADMIN, async (access, req, res) => {
    res.status(201).json({ message: "Invite sent", invite: await team.inviteMember(access, req.body) });
  }),
);
startupRouter.delete(
  "/:ref/team/invites/:id",
  authenticate,
  on(FOUNDER_AND_ADMIN, async (access, req, res) => {
    await team.revokeInvite(access, req.params.id);
    res.json({ message: "Invite cancelled" });
  }),
);
startupRouter.patch(
  "/:ref/team/members/:id",
  authenticate,
  validateBody(updateMemberSchema),
  on(FOUNDER_AND_ADMIN, async (access, req, res) => {
    res.json({ members: await team.updateMember(access, req.params.id, req.body) });
  }),
);
startupRouter.delete(
  "/:ref/team/members/:id",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    await team.removeMember(access, req.params.id);
    res.json({ message: "Removed from the team" });
  }),
);

// Progress updates.
startupRouter.get(
  "/:ref/updates",
  authenticate,
  on(EVERYONE, async (access, req, res) => {
    const type = isOneOf(UPDATE_TYPES, req.query.type) ? req.query.type : undefined;
    res.json({ updates: await progress.listUpdates(access, type) });
  }),
);
startupRouter.post(
  "/:ref/updates",
  authenticate,
  validateBody(progressUpdateSchema),
  on(TEAM, async (access, req, res) => {
    res.status(201).json({ message: "Update posted", update: await progress.createUpdate(access, req.body) });
  }),
);
startupRouter.put(
  "/:ref/updates/:id",
  authenticate,
  validateBody(progressUpdateSchema),
  on(TEAM, async (access, req, res) => {
    res.json({ message: "Update saved", update: await progress.editUpdate(access, req.params.id, req.body) });
  }),
);
startupRouter.post(
  "/:ref/updates/:id/comments",
  authenticate,
  validateBody(commentSchema),
  on(EVERYONE, async (access, req, res) => {
    res.status(201).json({ update: await progress.commentOnUpdate(access, req.params.id, req.body.body) });
  }),
);

// Milestones.
startupRouter.get(
  "/:ref/milestones",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json({ milestones: await progress.listMilestones(access) });
  }),
);
startupRouter.post(
  "/:ref/milestones",
  authenticate,
  validateBody(milestoneSchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.status(201).json({ milestone: await progress.saveMilestone(access, req.body) });
  }),
);
startupRouter.put(
  "/:ref/milestones/:id",
  authenticate,
  validateBody(milestoneSchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.json({ milestone: await progress.saveMilestone(access, req.body, req.params.id) });
  }),
);
startupRouter.delete(
  "/:ref/milestones/:id",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    await progress.deleteMilestone(access, req.params.id);
    res.json({ message: "Milestone deleted" });
  }),
);

// Budget.
startupRouter.get(
  "/:ref/budget",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, _req, res) => {
    res.json(await progress.getBudget(access));
  }),
);
startupRouter.post(
  "/:ref/budget",
  authenticate,
  validateBody(budgetEntrySchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.status(201).json({ entry: await progress.saveBudgetEntry(access, req.body) });
  }),
);
startupRouter.put(
  "/:ref/budget/:id",
  authenticate,
  validateBody(budgetEntrySchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.json({ entry: await progress.saveBudgetEntry(access, req.body, req.params.id) });
  }),
);
startupRouter.delete(
  "/:ref/budget/:id",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    await progress.deleteBudgetEntry(access, req.params.id);
    res.json({ message: "Entry deleted" });
  }),
);

// Messages with the incubation centre.
startupRouter.get(
  "/:ref/messages",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    const before = typeof req.query.before === "string" ? req.query.before : undefined;
    res.json(await progress.listMessages(access, before));
  }),
);
startupRouter.post(
  "/:ref/messages",
  authenticate,
  validateBody(messageSchema),
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.status(201).json({ message: await progress.sendMessage(access, req.body.body) });
  }),
);

// Connect requests from the feed.
startupRouter.get(
  "/:ref/connect",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    const status = isOneOf(["new", "contacted", "archived"] as const, req.query.status)
      ? (req.query.status as ConnectStatus)
      : undefined;
    res.json({ requests: await feed.listConnectRequests(access, status) });
  }),
);
startupRouter.patch(
  "/:ref/connect/:id",
  authenticate,
  validateBody(connectStatusSchema),
  // The admin too: the startups the admin listed (faculty startups) may have no team to answer.
  on(TEAM_AND_ADMIN, async (access, req, res) => {
    res.json({ request: await feed.setConnectStatus(access, req.params.id, req.body.status) });
  }),
);

// Mentors.
startupRouter.get(
  "/:ref/mentors",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, _req, res) => {
    res.json({ mentors: await mentors.listMentorsForStartup(access) });
  }),
);
startupRouter.get(
  "/:ref/mentors/matches",
  authenticate,
  on(TEAM_AND_ADMIN, async (access, _req, res) => {
    res.json(await mentors.getMentorMatches(access));
  }),
);
startupRouter.get(
  "/:ref/mentorships",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json({ mentorships: await mentors.listStartupMentorships(access) });
  }),
);
startupRouter.post(
  "/:ref/mentorships",
  authenticate,
  validateBody(mentorRequestSchema),
  on(FOUNDERS, async (access, req, res) => {
    res.status(201).json({
      message: "Request sent",
      mentorship: await mentors.requestMentor(access, req.body.mentorId, req.body.note),
    });
  }),
);
startupRouter.delete(
  "/:ref/mentorships/:id",
  authenticate,
  on(FOUNDERS, async (access, req, res) => {
    await mentors.withdrawRequest(access, req.params.id);
    res.json({ message: "Request withdrawn" });
  }),
);
startupRouter.post(
  "/:ref/mentorships/:id/end",
  authenticate,
  validateBody(endMentorshipSchema),
  on(FOUNDERS_AND_ADMIN, async (access, req, res) => {
    await mentors.endMentorshipForStartup(access, req.params.id, req.body.reason);
    res.json({ message: "Mentorship ended" });
  }),
);

// Meetings.
startupRouter.get(
  "/:ref/meetings",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json({ meetings: await meetings.listStartupMeetings(access) });
  }),
);
startupRouter.get(
  "/:ref/meetings/candidates",
  authenticate,
  on(EVERYONE, async (access, _req, res) => {
    res.json({ candidates: await meetings.getStartupMeetingCandidates(access) });
  }),
);
startupRouter.post(
  "/:ref/meetings",
  authenticate,
  validateBody(createMeetingSchema),
  on(EVERYONE, async (access, req, res) => {
    res.status(201).json({ message: "Meeting sent", meeting: await meetings.createStartupMeeting(access, req.body) });
  }),
);

// Discontinuing (the founder asks; the admin decides).
startupRouter.post(
  "/:ref/discontinue-request",
  authenticate,
  validateBody(discontinueRequestSchema),
  on(["founder"], async (access, req, res) => {
    await startups.requestDiscontinue(access, req.body.reason);
    res
      .status(201)
      .json({ message: "Request sent to the incubation centre", startup: await startups.getStartupView(access) });
  }),
);
startupRouter.delete(
  "/:ref/discontinue-request",
  authenticate,
  on(["founder"], async (access, _req, res) => {
    await startups.cancelDiscontinueRequest(access);
    res.json({ message: "Request cancelled", startup: await startups.getStartupView(access) });
  }),
);
