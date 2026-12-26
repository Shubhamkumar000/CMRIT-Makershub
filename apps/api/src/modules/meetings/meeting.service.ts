import {
  ACTOR_ROLE_LABELS,
  ADMIN_PARTICIPANT,
  type Actor,
  type ActorRole,
  type CreateMeetingInput,
  type MeetingCandidate,
  type MeetingKind,
  type MeetingView,
  type UpdateMeetingInput,
} from "@makershub/shared";
import { Types, type QueryFilter } from "mongoose";
import { config } from "../../config/env.js";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound, validationFailed } from "../../lib/errors.js";
import { formatIstDateTime, sendNoticeEmail } from "../../lib/mailer.js";
import { MentorModel, MentorshipModel } from "../mentors/mentor.model.js";
import * as notifications from "../notifications/notification.service.js";
import { actorFor, storedActor, toActor, viewerRoleOf, type StartupAccess } from "../startups/startup.access.js";
import { StartupMemberModel, StartupModel } from "../startups/startup.model.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import { MeetingModel, type Meeting, type MeetingDocument } from "./meeting.model.js";

const ADMIN_CANDIDATE: MeetingCandidate = { key: ADMIN_PARTICIPANT, name: "Incubation centre", role: "admin" };

// --- Who can be invited -------------------------------------------------------------------------------------------

export async function startupCandidates(startupId: Types.ObjectId): Promise<MeetingCandidate[]> {
  const members = await StartupMemberModel.find({ startupId }).sort({ joinedAt: 1 });
  const mentorships = await MentorshipModel.find({ startupId, state: "accepted" }).select("mentorId");
  const mentors = await MentorModel.find({ _id: { $in: mentorships.map((m) => m.mentorId) } }).select("email");
  const users = await UserModel.find({
    $or: [{ _id: { $in: members.map((m) => m.userId) } }, { email: { $in: mentors.map((m) => m.email) } }],
  }).select("name email");
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const mentorEmails = new Set(mentors.map((m) => m.email));
  const team = members.flatMap((m) => {
    const user = userById.get(String(m.userId));
    return user ? [{ key: String(user._id), name: user.name, role: m.role as ActorRole }] : [];
  });
  const mentorCandidates = users
    .filter((u) => mentorEmails.has(u.email) && !team.some((t) => t.key === String(u._id)))
    .map((u) => ({ key: String(u._id), name: u.name, role: "mentor" as const }));
  return [...team, ...mentorCandidates, ADMIN_CANDIDATE];
}

// --- Views --------------------------------------------------------------------------------------------------------

const isParticipant = (meeting: MeetingDocument, user: UserDocument) =>
  meeting.participants.some((p) => p.userId?.equals(user._id) || (isAdmin(user) && p.key === ADMIN_PARTICIPANT));

const canSee = (meeting: MeetingDocument, user: UserDocument) => isAdmin(user) || isParticipant(meeting, user);
const canEdit = (meeting: MeetingDocument, user: UserDocument) =>
  isAdmin(user) || (meeting.createdBy.userId?.equals(user._id) ?? false);

async function toMeetingView(meeting: MeetingDocument, viewer: UserDocument): Promise<MeetingView> {
  const startup = meeting.startupId ? await StartupModel.findById(meeting.startupId).select("profile.name") : null;
  return {
    id: String(meeting._id),
    context: meeting.context,
    applicationId: meeting.applicationId ? String(meeting.applicationId) : null,
    startupId: meeting.startupId ? String(meeting.startupId) : null,
    startupName: startup?.profile.name ?? null,
    businessId: meeting.businessId ? String(meeting.businessId) : null,
    title: meeting.title,
    kind: meeting.kind as MeetingKind,
    scheduledAt: meeting.scheduledAt.toISOString(),
    durationMinutes: meeting.durationMinutes,
    mode: meeting.mode,
    link: meeting.link ?? "",
    location: meeting.location ?? "",
    agenda: meeting.agenda ?? "",
    status: meeting.status,
    participants: meeting.participants.map((p) => ({ key: p.key, name: p.name, role: p.role as ActorRole })),
    createdBy: toActor(meeting.createdBy),
    notes: meeting.notes.map((n) => ({
      id: String(n._id),
      author: toActor(n.author),
      body: n.body,
      createdAt: n.createdAt.toISOString(),
    })),
    linkSentAt: meeting.linkSentAt?.toISOString() ?? null,
    canEdit: canEdit(meeting, viewer),
    createdAt: meeting.createdAt.toISOString(),
  };
}

const viewAll = (meetings: MeetingDocument[], viewer: UserDocument) =>
  Promise.all(meetings.map((m) => toMeetingView(m, viewer)));

// Where the admin sees a meeting.
const adminMeetingLink = (meeting: MeetingDocument) =>
  meeting.context === "application"
    ? `/admin/applications/${meeting.applicationId}`
    : meeting.context === "business"
      ? `/admin/msme/businesses/${meeting.businessId}?tab=meetings`
      : `/admin/startups/${meeting.startupId}?tab=meetings`;

// --- Sending ------------------------------------------------------------------------------------------------------

// Notifies (in the app) and emails every participant except the person who acted.
async function sendToParticipants(meeting: MeetingDocument, actor: Actor, what: "new" | "updated" | "cancelled") {
  const userIds = meeting.participants
    .filter((p) => p.userId && String(p.userId) !== actor.userId)
    .map((p) => p.userId!);
  const users = await UserModel.find({ _id: { $in: userIds } }).select("name email accountType");
  const when = formatIstDateTime(meeting.scheduledAt);
  const verb = { new: "scheduled", updated: "updated", cancelled: "cancelled" }[what];
  const link = (user: UserDocument) =>
    meeting.context === "application"
      ? "/dashboard?tab=incubation"
      : isAdmin(user)
        ? adminMeetingLink(meeting)
        : `/meetings/${meeting._id}`;
  const title = `${actor.name} ${verb} a meeting: ${meeting.title}`;
  const where =
    meeting.mode === "online"
      ? meeting.link || "The link will be shared before the meeting"
      : meeting.location || "To be confirmed";

  await Promise.all(
    users.map(async (user) => {
      await notifications.notifyUser(user._id, { type: "meeting", title, body: when, link: link(user) });
      await sendNoticeEmail({
        to: user.email,
        recipientName: user.name,
        subject: `Meeting ${verb}: ${meeting.title}`,
        paragraphs: [
          what === "cancelled"
            ? `${actor.name} cancelled this meeting.`
            : `${actor.name} ${verb} a meeting with you${meeting.mode === "online" && meeting.link ? ". Join with the link below." : "."}`,
        ],
        details: [
          ["When", `${when} (${meeting.durationMinutes} minutes)`],
          [meeting.mode === "online" ? "Join" : "Where", where],
          ["With", meeting.participants.map((p) => p.name).join(", ")],
          ...(meeting.agenda ? ([["Agenda", meeting.agenda]] as [string, string][]) : []),
        ],
        action:
          what !== "cancelled" && meeting.mode === "online" && meeting.link
            ? { label: "Join the meeting", url: meeting.link }
            : { label: "Open in MakerSpace", url: `${config.appUrl}${link(user)}` },
      });
    }),
  );
  if (meeting.participants.some((p) => p.key === ADMIN_PARTICIPANT) && actor.role !== "admin") {
    await notifications.notifyAdmins({
      type: "meeting",
      title,
      body: when,
      link: adminMeetingLink(meeting),
    });
  }
  meeting.linkSentAt = now();
  await meeting.save();
}

function resolveParticipants(keys: string[], candidates: MeetingCandidate[], creatorKey: string) {
  const byKey = new Map(candidates.map((c) => [c.key, c]));
  // Someone who has left the team (or a mentor whose mentorship ended) can no longer change who joins.
  if (!byKey.has(creatorKey)) throw forbidden("You are no longer connected to this startup");
  const unknown = keys.filter((k) => !byKey.has(k));
  if (unknown.length > 0) throw validationFailed([{ path: "participants", msg: "Choose participants from the list" }]);
  const chosen = new Set([...keys, creatorKey]);
  return [...chosen].map((key) => {
    const c = byKey.get(key)!;
    return { key, userId: key === ADMIN_PARTICIPANT ? null : new Types.ObjectId(key), name: c.name, role: c.role };
  });
}

const defaultKind = (participants: { role: string }[]): MeetingKind =>
  participants.some((p) => p.role === "mentor")
    ? "mentor"
    : participants.some((p) => p.role === "admin")
      ? "admin"
      : "team";

// --- Startup meetings ---------------------------------------------------------------------------------------------

export async function listStartupMeetings({ startup, user }: StartupAccess) {
  const meetings = await MeetingModel.find({ startupId: startup._id }).sort({ scheduledAt: -1 }).limit(200);
  return viewAll(
    meetings.filter((m) => canSee(m, user)),
    user,
  );
}

export async function getStartupMeetingCandidates({ startup }: StartupAccess) {
  return startupCandidates(startup._id);
}

// Meetings are scheduled ahead (with a little slack for one starting right now).
function assertUpcoming(scheduledAt: string) {
  if (new Date(scheduledAt).getTime() < now().getTime() - 6 * 60 * 60 * 1000) {
    throw validationFailed([{ path: "scheduledAt", msg: "Choose a time in the future" }]);
  }
}

export async function createStartupMeeting(access: StartupAccess, input: CreateMeetingInput) {
  assertUpcoming(input.scheduledAt);
  const { startup, user, role } = access;
  if (startup.status === "discontinued") throw conflict("This startup has been discontinued");
  const candidates = await startupCandidates(startup._id);
  const creatorKey = role === "admin" ? ADMIN_PARTICIPANT : String(user._id);
  const participants = resolveParticipants(input.participants, candidates, creatorKey);
  if (participants.length < 2)
    throw validationFailed([{ path: "participants", msg: "Choose at least one other person" }]);
  const actor = actorFor(user, role);
  const meeting = await MeetingModel.create({
    context: "startup",
    startupId: startup._id,
    ...input,
    kind: input.kind === "other" ? defaultKind(participants) : input.kind,
    scheduledAt: new Date(input.scheduledAt),
    participants,
    createdBy: storedActor(actor),
  });
  await sendToParticipants(meeting, actor, "new");
  return toMeetingView(meeting, user);
}

// --- Application review meetings ----------------------------------------------------------------------------------

export async function createApplicationMeeting(
  admin: UserDocument,
  application: { _id: Types.ObjectId; userId: Types.ObjectId | null; ventureName: string },
  input: CreateMeetingInput,
) {
  assertUpcoming(input.scheduledAt);
  if (!application.userId) throw conflict("This application has no account to invite");
  const applicant = await UserModel.findById(application.userId).select("name");
  if (!applicant) throw conflict("The applicant's account no longer exists");
  const actor = actorFor(admin, "admin");
  const meeting = await MeetingModel.create({
    context: "application",
    applicationId: application._id,
    ...input,
    kind: "review",
    scheduledAt: new Date(input.scheduledAt),
    participants: [
      { key: ADMIN_PARTICIPANT, userId: null, name: "Incubation centre", role: "admin" },
      { key: String(applicant._id), userId: applicant._id, name: applicant.name, role: "applicant" },
    ],
    createdBy: storedActor(actor),
  });
  await sendToParticipants(meeting, actor, "new");
  return meeting;
}

export async function listApplicationMeetings(applicationId: Types.ObjectId, viewer: UserDocument) {
  const meetings = await MeetingModel.find({ applicationId }).sort({ scheduledAt: -1 });
  return viewAll(
    meetings.filter((m) => canSee(m, viewer)),
    viewer,
  );
}

// --- MSME partner meetings (the business owner and the incubation centre) ---------------------------------------

export async function listBusinessMeetings(viewer: UserDocument, business: { _id: Types.ObjectId }) {
  const meetings = await MeetingModel.find({ businessId: business._id }).sort({ scheduledAt: -1 }).limit(200);
  return viewAll(
    meetings.filter((m) => canSee(m, viewer)),
    viewer,
  );
}

export async function createBusinessMeeting(
  user: UserDocument,
  side: "business" | "admin",
  business: { _id: Types.ObjectId; ownerId?: Types.ObjectId | null; status: string },
  input: CreateMeetingInput,
) {
  assertUpcoming(input.scheduledAt);
  if (business.status === "closed") throw conflict("This partnership has been closed");
  if (!business.ownerId) throw conflict("The business hasn't set up its account yet, so there is no one to invite");
  const owner = await UserModel.findById(business.ownerId).select("name");
  if (!owner) throw conflict("The business account no longer exists");
  const actor = actorFor(user, side === "admin" ? "admin" : "partner");
  const meeting = await MeetingModel.create({
    context: "business",
    businessId: business._id,
    ...input,
    kind: input.kind === "other" ? "admin" : input.kind,
    scheduledAt: new Date(input.scheduledAt),
    participants: [
      { key: ADMIN_PARTICIPANT, userId: null, name: "Incubation centre", role: "admin" },
      { key: String(owner._id), userId: owner._id, name: owner.name, role: "partner" },
    ],
    createdBy: storedActor(actor),
  });
  await sendToParticipants(meeting, actor, "new");
  return toMeetingView(meeting, user);
}

// --- Any meeting --------------------------------------------------------------------------------------------------

async function findVisibleMeeting(user: UserDocument, id: string) {
  const meeting = Types.ObjectId.isValid(id) ? await MeetingModel.findById(id) : null;
  if (!meeting || !canSee(meeting, user)) throw notFound("Meeting not found");
  return meeting;
}

export async function getMeeting(user: UserDocument, id: string) {
  return toMeetingView(await findVisibleMeeting(user, id), user);
}

async function actorInMeeting(meeting: MeetingDocument, user: UserDocument): Promise<Actor> {
  if (isAdmin(user)) return actorFor(user, "admin");
  const participant = meeting.participants.find((p) => p.userId?.equals(user._id));
  if (participant) return actorFor(user, participant.role as ActorRole);
  if (meeting.startupId) {
    const startup = await StartupModel.findById(meeting.startupId);
    const role = startup ? await viewerRoleOf(user, startup) : null;
    if (role) return actorFor(user, role);
  }
  return actorFor(user, "member");
}

// Past meetings stay readable, but only people still connected may add to them: not a removed team member or a
// mentor whose mentorship ended, and nobody but the admin once the startup is discontinued.
async function assertCanWrite(meeting: MeetingDocument, user: UserDocument) {
  if (isAdmin(user) || meeting.context !== "startup" || !meeting.startupId) return;
  const startup = await StartupModel.findById(meeting.startupId);
  if (!startup) throw notFound("Meeting not found");
  if (startup.status === "discontinued") throw forbidden("This startup has been discontinued");
  if (!(await viewerRoleOf(user, startup))) {
    throw forbidden("You're no longer part of this startup, so you can't change its meetings");
  }
}

export async function updateMeeting(user: UserDocument, id: string, input: UpdateMeetingInput) {
  const meeting = await findVisibleMeeting(user, id);
  await assertCanWrite(meeting, user);
  if (!canEdit(meeting, user)) throw notFound("Meeting not found");
  if (meeting.status === "cancelled") throw conflict("This meeting was cancelled");
  const actor = await actorInMeeting(meeting, user);

  if (input.participants) {
    const candidates =
      meeting.context === "startup"
        ? await startupCandidates(meeting.startupId!)
        : meeting.participants.map((p) => ({ key: p.key, name: p.name, role: p.role as ActorRole }));
    const creatorKey = isAdmin(user) ? ADMIN_PARTICIPANT : String(user._id);
    meeting.set("participants", resolveParticipants(input.participants, candidates, creatorKey));
  }
  const { participants: _p, status, scheduledAt, ...rest } = input;
  meeting.set(rest);
  if (scheduledAt) {
    assertUpcoming(scheduledAt);
    meeting.scheduledAt = new Date(scheduledAt);
  }
  if (meeting.mode === "in_person" && !meeting.location) {
    throw validationFailed([{ path: "location", msg: "Say where you will meet" }]);
  }
  if (status === "cancelled") meeting.status = "cancelled";
  await meeting.save();
  await sendToParticipants(meeting, actor, status === "cancelled" ? "cancelled" : "updated");
  return toMeetingView(meeting, user);
}

export async function addMeetingNote(user: UserDocument, id: string, body: string) {
  const meeting = await findVisibleMeeting(user, id);
  await assertCanWrite(meeting, user);
  const actor = await actorInMeeting(meeting, user);
  meeting.notes.push({ author: storedActor(actor), body });
  await meeting.save();
  const label = ACTOR_ROLE_LABELS[actor.role];
  const others = meeting.participants.filter((p) => p.userId && String(p.userId) !== actor.userId);
  await Promise.all(
    others.map((p) =>
      notifications.notifyUser(p.userId!, {
        type: "meeting",
        title: `${label} ${actor.name} added a note to "${meeting.title}"`,
        body: body.slice(0, 140),
        link: meeting.context === "application" ? "/dashboard?tab=incubation" : `/meetings/${meeting._id}`,
      }),
    ),
  );
  return toMeetingView(meeting, user);
}

// Upcoming meetings for the account (any context), for the dashboard.
export async function listMyMeetings(user: UserDocument) {
  const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
  const filter: QueryFilter<Meeting> = isAdmin(user)
    ? { "participants.key": ADMIN_PARTICIPANT, scheduledAt: { $gte: since }, status: "scheduled" }
    : { "participants.userId": user._id, scheduledAt: { $gte: since }, status: "scheduled" };
  const meetings = await MeetingModel.find(filter).sort({ scheduledAt: 1 }).limit(50);
  return viewAll(meetings, user);
}
