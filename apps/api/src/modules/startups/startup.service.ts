import {
  ADMIN_STARTUPS_PAGE_SIZE,
  addDays,
  currentMonth,
  currentWeekStart,
  founderTagOf,
  makerspaceDateKey,
  PRODUCT_STAGES,
  STARTUP_STATUS_LABELS,
  type AdminStartupsQuery,
  listedFounderTag,
  type AdminCreateStartupInput,
  type ApplicationAnswers,
  type ListedFounder,
  type StartupProfile,
  type StartupStage,
  type StartupStatus,
  type StartupSummaryView,
  type StartupView,
  type StartupViewerRole,
} from "@makershub/shared";
import { randomBytes } from "node:crypto";
import { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, notFound } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import type { ApplicationDocument } from "../applications/application.model.js";
import { MentorshipModel } from "../mentors/mentor.model.js";
import * as notifications from "../notifications/notification.service.js";
import { UserModel, type UserDocument } from "../users/user.model.js";
import { adminStartupLink, dashboardLink, mentorProfileFor, notifyTeam, type StartupAccess } from "./startup.access.js";
import { ConnectRequestModel, MilestoneModel, StartupMessageModel } from "./startup-records.model.js";
import { StartupMemberModel, StartupModel, type Startup, type StartupDocument } from "./startup.model.js";

// --- Creating a startup from an application -----------------------------------------------------------------------

export const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48)
    .replace(/^-|-$/g, "") || "startup";

// Words used in /api/startups/... paths, so a startup slug must never be one of them.
const RESERVED_SLUGS = new Set(["feed", "mine", "invites", "public", "new", "admin"]);

async function uniqueSlug(name: string) {
  const base = slugify(name);
  if (!RESERVED_SLUGS.has(base) && !(await StartupModel.exists({ slug: base }))) return base;
  for (;;) {
    const candidate = `${base}-${randomBytes(2).toString("hex")}`;
    if (!(await StartupModel.exists({ slug: candidate }))) return candidate;
  }
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

// A first version of the public profile, filled from the application so the team never starts from a blank page.
export function profileFromApplication(name: string, track: string, answers: ApplicationAnswers): StartupProfile {
  const basics = track === "startup" ? answers.startupBasics : answers.ideaBasics;
  const solution =
    track === "startup" ? answers.solutionDetails?.solutionExplanation : answers.solutionDetails?.ideaDetails;
  const stage = str(answers.productStage?.currentStage);
  const screenshots = Array.isArray(answers.productStage?.screenshots)
    ? (answers.productStage!.screenshots as string[])
    : [];
  const pitch = str(basics?.elevatorPitch);
  return {
    name,
    tagline: (str(basics?.tagline) || pitch).slice(0, 120),
    logo: "",
    about: pitch.slice(0, 2000),
    problem: str(basics?.problemStatement).slice(0, 1500),
    solution: str(solution).slice(0, 1500),
    stage: ((PRODUCT_STAGES as readonly string[]).includes(stage) ? stage : "Idea") as StartupStage,
    sector: "",
    foundedOn: "",
    website: str(answers.productStage?.demoLink),
    links: [],
    extraSections: [],
    media: screenshots.slice(0, 10).map((url) => ({ kind: "image" as const, url, posterUrl: "", duration: null })),
  };
}

const searchTextOf = (startup: Pick<Startup, "profile">, founderName: string) =>
  [startup.profile.name, startup.profile.tagline, startup.profile.sector, founderName].join(" ").toLowerCase();

export async function createStartupFromApplication(application: ApplicationDocument, name: string) {
  if (!application.userId) throw conflict("This application has no account to give the startup dashboard to");
  const founder = await UserModel.findById(application.userId);
  if (!founder) throw conflict("The applicant's account no longer exists");

  const at = now();
  const profile = profileFromApplication(name, application.track, (application.answers ?? {}) as ApplicationAnswers);
  const startup = await StartupModel.create({
    slug: await uniqueSlug(name),
    applicationId: application._id,
    founderId: founder._id,
    profile,
    incubatedAt: at,
    statusChangedAt: at,
    searchText: searchTextOf({ profile } as Startup, founder.name),
  });
  await StartupMemberModel.create({ startupId: startup._id, userId: founder._id, role: "founder", joinedAt: at });

  // The goals from the application become the first milestones.
  const answers = (application.answers ?? {}) as ApplicationAnswers;
  const today = makerspaceDateKey(at);
  const goals = [
    { title: "3-month goals", description: str(answers.roadmapVision?.goals3Months), targetDate: addDays(today, 90) },
    { title: "6-month goals", description: str(answers.roadmapVision?.goals6Months), targetDate: addDays(today, 180) },
  ].filter((g) => g.description);
  if (goals.length > 0) await MilestoneModel.insertMany(goals.map((g) => ({ ...g, startupId: startup._id })));
  return startup;
}

// A startup that was at the centre before the platform (no application). Its founders are listed by name until they
// join; the admin can invite the founder by email. It goes on the feed straight away if the admin chooses.
export async function createStartupAsAdmin(input: AdminCreateStartupInput) {
  const at = now();
  const profile: StartupProfile = {
    name: input.name,
    tagline: input.tagline,
    logo: "",
    about: input.about,
    problem: "",
    solution: "",
    stage: input.stage,
    sector: input.sector,
    foundedOn: input.foundedOn,
    website: input.website,
    links: [],
    extraSections: input.extraSections,
    media: [],
  };
  return StartupModel.create({
    slug: await uniqueSlug(input.name),
    source: "admin",
    founderId: null,
    listedFounders: input.founders,
    profile,
    feed: input.showOnFeed ? { status: "live", approvedAt: at, submittedAt: at, updatedAt: at } : { status: "draft" },
    incubatedAt: at,
    statusChangedAt: at,
    searchText: [input.name, input.tagline, input.sector, ...input.founders.map((f) => f.name)].join(" ").toLowerCase(),
  });
}

export async function setListedFounders(access: StartupAccess, founders: ListedFounder[]) {
  access.startup.set("listedFounders", founders);
  await refreshSearchText(access.startup);
  await access.startup.save();
  return getStartupView(access);
}

// --- Views ----------------------------------------------------------------------------------------------------

const previousWeekStart = (at: Date) => addDays(currentWeekStart(at), -7);
const previousMonth = (at: Date) => {
  const [year, month] = currentMonth(at).split("-").map(Number) as [number, number];
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
};

// Weekly updates are expected every week; an update is overdue once a whole week has gone by without one.
function updateState(startup: StartupDocument, at: Date) {
  const week = currentWeekStart(at);
  const lastWeek = previousWeekStart(at);
  const incubatedDay = makerspaceDateKey(startup.incubatedAt);
  // Updates are expected from a team on the platform: not from a startup the admin listed whose founder hasn't joined.
  const active = startup.status !== "discontinued" && Boolean(startup.founderId);
  const weeklyUpdateOverdue =
    active && incubatedDay < lastWeek && (!startup.lastWeeklyPeriod || startup.lastWeeklyPeriod < lastWeek);
  const weeklyUpdateDue = active && startup.lastWeeklyPeriod !== week;
  // The review of a month is due from the 25th of that month, and overdue once the next month has started.
  const month = currentMonth(at);
  const prevMonth = previousMonth(at);
  const dayOfMonth = Number(makerspaceDateKey(at).slice(8, 10));
  const lastMonthly = startup.lastMonthlyPeriod ?? "";
  const monthlyUpdateDue =
    active &&
    ((incubatedDay.slice(0, 7) < month && lastMonthly < prevMonth) || (dayOfMonth >= 25 && lastMonthly < month));
  return { week, month, weeklyUpdateOverdue, weeklyUpdateDue, monthlyUpdateDue };
}

const isOnFeed = (startup: StartupDocument) =>
  startup.status !== "discontinued" &&
  startup.feed.status === "live" &&
  !startup.feed.founderHidden &&
  !startup.feed.adminHidden;

type ViewExtras = {
  founder: Pick<UserDocument, "name" | "accountType" | "institution"> | null;
  unread: number;
  newConnect: number;
  mentorCount: number;
};

function toSummary(startup: StartupDocument, extras: ViewExtras, at: Date): StartupSummaryView {
  const state = updateState(startup, at);
  return {
    id: String(startup._id),
    slug: startup.slug,
    name: startup.profile.name,
    tagline: startup.profile.tagline ?? "",
    logo: startup.profile.logo ?? "",
    stage: startup.profile.stage as StartupStage,
    status: startup.status as StartupStatus,
    founderName: extras.founder?.name ?? startup.listedFounders?.[0]?.name ?? "No founder yet",
    founderTag: extras.founder
      ? founderTagOf(extras.founder)
      : startup.listedFounders?.[0]
        ? listedFounderTag(startup.listedFounders[0] as ListedFounder)
        : "",
    feedStatus: startup.feed.status,
    feedHidden: !isOnFeed(startup) && startup.feed.status === "live",
    lastWeeklyUpdate: startup.lastWeeklyPeriod ?? null,
    weeklyUpdateOverdue: state.weeklyUpdateOverdue,
    unreadMessages: extras.unread,
    newConnectRequests: extras.newConnect,
    discontinueRequested: Boolean(startup.discontinueRequest),
    mentorCount: extras.mentorCount,
    incubatedAt: startup.incubatedAt.toISOString(),
  };
}

// Unread messages for one side: messages from the other side newer than the last one that side saw.
async function unreadCount(startup: StartupDocument, side: "startup" | "admin") {
  const readUpTo = startup.messagesReadUpTo?.[side] ?? null;
  return StartupMessageModel.countDocuments({
    startupId: startup._id,
    side: side === "startup" ? "admin" : "startup",
    ...(readUpTo ? { _id: { $gt: readUpTo } } : {}),
  });
}

async function extrasFor(startups: StartupDocument[], side: "startup" | "admin" | null) {
  const ids = startups.map((s) => s._id);
  const [founders, connects, mentors, unread] = await Promise.all([
    UserModel.find({ _id: { $in: startups.map((s) => s.founderId) } }).select("name accountType institution"),
    ConnectRequestModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { startupId: { $in: ids }, status: "new" } },
      { $group: { _id: "$startupId", count: { $sum: 1 } } },
    ]),
    MentorshipModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { startupId: { $in: ids }, state: "accepted" } },
      { $group: { _id: "$startupId", count: { $sum: 1 } } },
    ]),
    side ? Promise.all(startups.map((s) => unreadCount(s, side))) : Promise.resolve(startups.map(() => 0)),
  ]);
  const byId = <T extends { _id: Types.ObjectId }>(rows: T[]) => new Map(rows.map((r) => [String(r._id), r]));
  const founderMap = byId(founders);
  const connectMap = byId(connects);
  const mentorMap = byId(mentors);
  return startups.map((s, i): ViewExtras => ({
    founder: founderMap.get(String(s.founderId)) ?? null,
    newConnect: connectMap.get(String(s._id))?.count ?? 0,
    mentorCount: mentorMap.get(String(s._id))?.count ?? 0,
    unread: unread[i] ?? 0,
  }));
}

export async function toStartupView(startup: StartupDocument, role: StartupViewerRole): Promise<StartupView> {
  const side = role === "admin" ? "admin" : role === "mentor" ? null : "startup";
  const [extras] = await extrasFor([startup], side);
  const at = now();
  const state = updateState(startup, at);
  const feed = startup.feed;
  const isTeamOrAdmin = role !== "mentor";
  return {
    ...toSummary(startup, extras!, at),
    // Mentors don't see connect requests or the message thread.
    newConnectRequests: isTeamOrAdmin ? extras!.newConnect : 0,
    viewerRole: role,
    profile: startup.toObject().profile as StartupProfile,
    feed: {
      status: feed.status,
      founderHidden: feed.founderHidden,
      adminHidden: feed.adminHidden,
      adminHiddenReason: feed.adminHiddenReason,
      rejectionReason: feed.rejectionReason,
      approvedAt: feed.approvedAt?.toISOString() ?? null,
      submittedAt: feed.submittedAt?.toISOString() ?? null,
    },
    applicationId: startup.applicationId ? String(startup.applicationId) : null,
    listedFounders: (startup.toObject().listedFounders ?? []) as ListedFounder[],
    hasFounderAccount: Boolean(startup.founderId),
    discontinueRequest: startup.discontinueRequest
      ? {
          reason: startup.discontinueRequest.reason,
          requestedBy: startup.discontinueRequest.requestedBy,
          requestedAt: startup.discontinueRequest.requestedAt.toISOString(),
        }
      : null,
    statusReason: startup.statusReason ?? "",
    currentWeek: state.week,
    currentMonth: state.month,
    weeklyUpdateDue: state.weeklyUpdateDue,
    monthlyUpdateDue: state.monthlyUpdateDue,
    ...(role === "admin" ? { adminNotes: startup.adminNotes ?? "" } : {}),
    ...(role !== "mentor" ? { mentorNeeds: startup.mentorNeeds ?? "" } : {}),
  };
}

export const getStartupView = (access: StartupAccess) => toStartupView(access.startup, access.role);

// The startups an account can open: its own teams, and those it mentors.
export async function listMyStartups(user: UserDocument) {
  const memberships = await StartupMemberModel.find({ userId: user._id });
  const mentor = await mentorProfileFor(user);
  const mentored = mentor
    ? await MentorshipModel.find({ mentorId: mentor._id, state: "accepted" }).select("startupId")
    : [];
  const roleById = new Map<string, StartupViewerRole>([
    ...mentored.map((m) => [String(m.startupId), "mentor" as const] as const),
    ...memberships.map((m) => [String(m.startupId), m.role as StartupViewerRole] as const),
  ]);
  const startups = await StartupModel.find({ _id: { $in: [...roleById.keys()] } }).sort({ incubatedAt: -1 });
  const extras = await extrasFor(startups, "startup");
  const at = now();
  return startups.map((s, i) => {
    const viewerRole = roleById.get(String(s._id))!;
    const summary = toSummary(s, extras[i]!, at);
    // Mentors don't see the team's messages or connect requests.
    return viewerRole === "mentor"
      ? { ...summary, unreadMessages: 0, newConnectRequests: 0, viewerRole }
      : { ...summary, viewerRole };
  });
}

// --- Admin -------------------------------------------------------------------------------------------------------

export async function listStartupsForAdmin(query: AdminStartupsQuery) {
  const at = now();
  const conditions: QueryFilter<Startup>[] = [];
  if (query.status) conditions.push({ status: query.status });
  if (query.q)
    conditions.push({ $or: [{ searchText: containsInsensitive(query.q) }, { slug: containsInsensitive(query.q) }] });
  if (query.attention === "feed_pending") conditions.push({ "feed.status": "pending" });
  if (query.attention === "discontinue_requested") conditions.push({ discontinueRequest: { $ne: null } });
  if (query.attention === "update_overdue") {
    const lastWeek = previousWeekStart(at);
    conditions.push({
      status: { $ne: "discontinued" },
      founderId: { $ne: null },
      incubatedAt: { $lt: new Date(`${lastWeek}T00:00:00+05:30`) },
      $or: [{ lastWeeklyPeriod: null }, { lastWeeklyPeriod: { $lt: lastWeek } }],
    });
  }
  if (query.attention === "unread") {
    // The startup wrote last and the admin has not read it since.
    conditions.push({
      lastMessageSide: "startup",
      $expr: {
        $or: [{ $eq: ["$messagesReadUpTo.admin", null] }, { $gt: ["$lastMessageId", "$messagesReadUpTo.admin"] }],
      },
    });
  }
  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const [startups, total, counts, attention] = await Promise.all([
    StartupModel.find(filter)
      .sort({ incubatedAt: -1 })
      .skip((query.page - 1) * ADMIN_STARTUPS_PAGE_SIZE)
      .limit(ADMIN_STARTUPS_PAGE_SIZE),
    StartupModel.countDocuments(filter),
    StartupModel.aggregate<{ _id: StartupStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Promise.all([
      StartupModel.countDocuments({ "feed.status": "pending" }),
      StartupModel.countDocuments({ discontinueRequest: { $ne: null } }),
    ]),
  ]);
  const extras = await extrasFor(startups, "admin");
  return {
    startups: startups.map((s, i) => toSummary(s, extras[i]!, at)),
    total,
    page: query.page,
    pageSize: ADMIN_STARTUPS_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])) as Partial<Record<StartupStatus, number>>,
    feedPending: attention[0],
    discontinueRequests: attention[1],
  };
}

export async function setMentorNeeds(access: StartupAccess, mentorNeeds: string) {
  access.startup.mentorNeeds = mentorNeeds;
  await access.startup.save();
  return getStartupView(access);
}

export async function setAdminNotes(access: StartupAccess, adminNotes: string) {
  access.startup.adminNotes = adminNotes;
  await access.startup.save();
  return getStartupView(access);
}

// --- Lifecycle ---------------------------------------------------------------------------------------------------

export async function requestDiscontinue({ startup, user }: StartupAccess, reason: string) {
  if (startup.status === "discontinued") throw conflict("This startup is already discontinued");
  if (startup.discontinueRequest) throw conflict("A request to discontinue is already waiting for the admin");
  startup.discontinueRequest = { reason, requestedById: user._id, requestedBy: user.name, requestedAt: now() };
  await startup.save();
  await notifications.notifyAdmins({
    type: "startup_status",
    title: `${startup.profile.name} asked to be discontinued`,
    body: reason.slice(0, 200),
    link: adminStartupLink(startup),
  });
  await notifyTeam(
    startup._id,
    {
      type: "startup_status",
      title: `${user.name} asked the incubation centre to discontinue ${startup.profile.name}`,
      link: dashboardLink(startup, "settings"),
    },
    user._id,
  );
}

export async function cancelDiscontinueRequest({ startup }: StartupAccess) {
  if (!startup.discontinueRequest) throw conflict("There is no request to cancel");
  startup.discontinueRequest = null;
  await startup.save();
}

async function changeStatus(startup: StartupDocument, status: StartupStatus, reason: string, actorName: string) {
  const previous = startup.status;
  startup.status = status;
  startup.statusReason = reason;
  startup.statusChangedAt = now();
  startup.discontinueRequest = null;
  await startup.save();
  if (previous !== status) {
    await notifyTeam(startup._id, {
      type: "startup_status",
      title: `${startup.profile.name} is now ${STARTUP_STATUS_LABELS[status].toLowerCase()}`,
      body: reason ? `${actorName}: ${reason.slice(0, 200)}` : "",
      link: dashboardLink(startup),
    });
  }
}

export async function decideDiscontinue(access: StartupAccess, approve: boolean, note: string) {
  const { startup } = access;
  if (!startup.discontinueRequest) throw conflict("There is no request to decide on");
  if (approve) {
    await changeStatus(startup, "discontinued", note || startup.discontinueRequest.reason, "Incubation centre");
  } else {
    startup.discontinueRequest = null;
    await startup.save();
    await notifyTeam(startup._id, {
      type: "startup_status",
      title: `The incubation centre declined the request to discontinue ${startup.profile.name}`,
      body: note.slice(0, 200),
      link: dashboardLink(startup, "settings"),
    });
  }
  return getStartupView(access);
}

export async function setStatusAsAdmin(access: StartupAccess, status: StartupStatus, reason: string) {
  await changeStatus(access.startup, status, reason, "Incubation centre");
  return getStartupView(access);
}

export async function refreshSearchText(startup: StartupDocument) {
  const founder = startup.founderId ? await UserModel.findById(startup.founderId).select("name") : null;
  // The founder with an account and the founders the admin listed, so the admin can search by either.
  startup.searchText = searchTextOf(
    startup,
    [founder?.name ?? "", ...(startup.listedFounders ?? []).map((f) => f.name)].join(" ").trim(),
  );
}

export async function findStartupOrThrow(id: string) {
  const startup = Types.ObjectId.isValid(id) ? await StartupModel.findById(id) : null;
  if (!startup) throw notFound("Startup not found");
  return startup;
}
