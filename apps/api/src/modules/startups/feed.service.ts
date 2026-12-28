import {
  CONNECT_DAILY_LIMIT,
  FEED_PAGE_SIZE,
  feedReadinessProblems,
  founderKindOf,
  listedFounderTag,
  type ListedFounder,
  founderTagOf,
  type ConnectRequestInput,
  type ConnectRequestView,
  type ConnectStatus,
  type FeedCard,
  type FeedFounder,
  type FeedModerationInput,
  type FeedPage,
  type FounderKind,
  type MediaItem,
  type PublicStartupView,
  type StartupProfile,
  type StartupProfileInput,
  type StartupStage,
  type StartupStatus,
} from "@makershub/shared";
import { createHash } from "node:crypto";
import { Types, type QueryFilter } from "mongoose";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound, validationFailed } from "../../lib/errors.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { MentorModel, MentorshipModel } from "../mentors/mentor.model.js";
import * as notifications from "../notifications/notification.service.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import { adminStartupLink, assertActive, dashboardLink, notifyTeam, type StartupAccess } from "./startup.access.js";
import { refreshSearchText, toStartupView } from "./startup.service.js";
import { ConnectRequestModel } from "./startup-records.model.js";
import { StartupMemberModel, StartupModel, type Startup, type StartupDocument } from "./startup.model.js";

const DAY = 24 * 60 * 60 * 1000;
// Startups whose profile changed in the last two weeks come first in the feed; the rest are shuffled daily.
const RECENT_DAYS = 14;

// On the public feed: incubating or alumni, approved, and not hidden by the team or the admin.
const LIVE_FILTER: QueryFilter<Startup> = {
  status: { $in: ["incubating", "graduated"] as StartupStatus[] },
  "feed.status": "live",
  "feed.founderHidden": false,
  "feed.adminHidden": false,
};

// --- Editing the profile ------------------------------------------------------------------------------------------

function assertOwnMedia(profile: StartupProfileInput) {
  const urls = [profile.logo, ...profile.media.flatMap((m) => [m.url, m.posterUrl])].filter(Boolean);
  if (urls.some((url) => !isOwnStoredFileUrl(url))) {
    throw validationFailed([{ path: "media", msg: "Photos and videos must be uploaded from this page" }]);
  }
}

export async function updateProfile(access: StartupAccess, profile: StartupProfileInput) {
  const { startup } = access;
  assertActive(startup);
  assertOwnMedia(profile);
  startup.set("profile", profile);
  if (startup.feed.status === "live") startup.feed.updatedAt = now();
  await refreshSearchText(startup);
  await startup.save();
  return toStartupView(startup, access.role);
}

export async function submitForApproval(access: StartupAccess) {
  const { startup, user } = access;
  assertActive(startup);
  if (startup.feed.status === "live") throw conflict("Your startup is already on the feed");
  if (startup.feed.status === "pending") throw conflict("Already waiting for the admin's approval");
  const problems = feedReadinessProblems(startup.toObject().profile as StartupProfile);
  if (problems.length > 0) throw validationFailed(problems.map((msg) => ({ path: "profile", msg })));
  startup.feed.status = "pending";
  startup.feed.submittedAt = now();
  startup.feed.rejectionReason = "";
  await startup.save();
  await notifications.notifyAdmins({
    type: "startup_feed",
    title: `${startup.profile.name} is waiting for feed approval`,
    body: `Sent by ${user.name}`,
    link: adminStartupLink(startup, "feed"),
  });
  return toStartupView(startup, access.role);
}

// The team can take an approved startup off the feed for a while and put it back.
export async function setFounderVisibility(access: StartupAccess, visible: boolean) {
  const { startup } = access;
  if (startup.feed.status !== "live") throw conflict("Your startup is not on the feed yet");
  startup.feed.founderHidden = !visible;
  if (visible) startup.feed.updatedAt = now();
  await startup.save();
  return toStartupView(startup, access.role);
}

export async function moderateFeed(access: StartupAccess, input: FeedModerationInput) {
  const { startup } = access;
  const feed = startup.feed;
  const notify = (title: string, body = "") =>
    notifyTeam(startup._id, { type: "startup_feed", title, body, link: dashboardLink(startup, "feed") });

  switch (input.action) {
    case "approve":
      if (feed.status !== "pending") throw conflict("Nothing is waiting for approval");
      feed.status = "live";
      feed.approvedAt = now();
      feed.updatedAt = now();
      feed.rejectionReason = "";
      await startup.save();
      await notify(`${startup.profile.name} is live on the startup feed`, "Anyone can now see it from the home page.");
      break;
    case "reject":
      if (feed.status !== "pending") throw conflict("Nothing is waiting for approval");
      feed.status = "rejected";
      feed.rejectionReason = input.reason;
      await startup.save();
      await notify(`Changes needed before ${startup.profile.name} goes on the feed`, input.reason);
      break;
    case "hide":
      feed.adminHidden = true;
      feed.adminHiddenReason = input.reason;
      await startup.save();
      await notify(`The incubation centre took ${startup.profile.name} off the feed`, input.reason);
      break;
    case "unhide":
      feed.adminHidden = false;
      feed.adminHiddenReason = "";
      feed.updatedAt = now();
      await startup.save();
      await notify(`${startup.profile.name} is back on the startup feed`);
      break;
  }
  return toStartupView(startup, access.role);
}

// --- The public feed ----------------------------------------------------------------------------------------------

// A name without titles, dots and case, to match a listed founder with the account they joined with.
const personKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(dr|mr|mrs|ms|prof|er)\b\.?/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function foundersOf(startups: StartupDocument[]) {
  const members = await StartupMemberModel.find({
    startupId: { $in: startups.map((s) => s._id) },
    role: { $in: ["founder", "cofounder"] },
  }).sort({ joinedAt: 1 });
  const users = await UserModel.find({ _id: { $in: members.map((m) => m.userId) } }).select(
    "name accountType institution",
  );
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const result = new Map<string, FeedFounder[]>();
  for (const member of members) {
    const user = userById.get(String(member.userId));
    if (!user) continue;
    const list = result.get(String(member.startupId)) ?? [];
    const founder = { name: user.name, tag: founderTagOf(user), kind: founderKindOf(user.accountType) };
    // The founder first, then co-founders.
    if (member.role === "founder") list.unshift(founder);
    else list.push(founder);
    result.set(String(member.startupId), list);
  }
  // Startups the admin added: their listed founders stay on the card until each one joins with an account
  // ("Mrs. Preeti Jacob" listed and "Preeti Jacob" joined are the same person).
  for (const startup of startups) {
    if (!startup.listedFounders?.length) continue;
    const list = result.get(String(startup._id)) ?? [];
    const joined = list.map((f) => personKey(f.name));
    for (const listed of startup.listedFounders) {
      const key = personKey(listed.name);
      if (joined.some((name) => name === key || name.includes(key) || key.includes(name))) continue;
      list.push({
        name: listed.name,
        tag: listedFounderTag(listed as ListedFounder),
        kind: listed.kind as FounderKind,
      });
    }
    result.set(String(startup._id), list);
  }
  return result;
}

const toCard = (startup: StartupDocument, founders: FeedFounder[]): FeedCard => ({
  id: String(startup._id),
  slug: startup.slug,
  name: startup.profile.name,
  tagline: startup.profile.tagline ?? "",
  excerpt: (startup.profile.about ?? "").slice(0, 360),
  logo: startup.profile.logo ?? "",
  media: (startup.toObject().profile.media ?? []) as MediaItem[],
  founders,
  stage: startup.profile.stage as StartupStage,
  status: startup.status as StartupStatus,
});

const hashOrder = (seed: string, id: string) => createHash("sha1").update(`${seed}:${id}`).digest("hex");

const encodeCursor = (seed: string, offset: number) =>
  Buffer.from(JSON.stringify({ seed, offset })).toString("base64url");
function decodeCursor(cursor?: string): { seed: string; offset: number } | null {
  if (!cursor) return null;
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString()) as { seed?: unknown; offset?: unknown };
    if (typeof value.seed === "string" && Number.isInteger(value.offset) && (value.offset as number) >= 0) {
      return { seed: value.seed, offset: value.offset as number };
    }
  } catch {
    // An invalid cursor starts from the beginning.
  }
  return null;
}

// Recently active startups first (newest change first), then everyone else in an order that changes daily, so the
// same startups are not always on top. Paged with a cursor that remembers the order's seed.
export async function getFeed(query: { cursor?: string; kind?: FounderKind; seed?: string }): Promise<FeedPage> {
  const position = decodeCursor(query.cursor);
  const seed = position?.seed ?? query.seed ?? new Date(now().getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const offset = position?.offset ?? 0;

  const all = await StartupModel.find(LIVE_FILTER).select("_id founderId listedFounders feed.updatedAt");
  let candidates = all;
  if (query.kind) {
    const founders = await UserModel.find({ _id: { $in: all.map((s) => s.founderId) } }).select("accountType");
    const kindById = new Map(founders.map((f) => [String(f._id), founderKindOf(f.accountType)]));
    candidates = all.filter(
      (s) => (s.founderId ? kindById.get(String(s.founderId)) : s.listedFounders?.[0]?.kind) === query.kind,
    );
  }
  const recentSince = now().getTime() - RECENT_DAYS * DAY;
  const updatedAt = (s: (typeof all)[number]) => s.feed?.updatedAt?.getTime() ?? 0;
  const recent = candidates.filter((s) => updatedAt(s) >= recentSince).sort((a, b) => updatedAt(b) - updatedAt(a));
  const rest = candidates
    .filter((s) => updatedAt(s) < recentSince)
    .sort((a, b) => hashOrder(seed, String(a._id)).localeCompare(hashOrder(seed, String(b._id))));
  const ordered = [...recent, ...rest];

  const pageIds = ordered.slice(offset, offset + FEED_PAGE_SIZE).map((s) => s._id);
  const startups = await StartupModel.find({ _id: { $in: pageIds } });
  const byId = new Map(startups.map((s) => [String(s._id), s]));
  const page = pageIds.map((id) => byId.get(String(id))).filter((s): s is StartupDocument => Boolean(s));
  const founders = await foundersOf(page);
  const nextOffset = offset + FEED_PAGE_SIZE;
  return {
    startups: page.map((s) => toCard(s, founders.get(String(s._id)) ?? [])),
    nextCursor: nextOffset < ordered.length ? encodeCursor(seed, nextOffset) : null,
  };
}

async function findLiveStartup(slug: string) {
  const startup = await StartupModel.findOne({ ...LIVE_FILTER, slug: slug.toLowerCase() });
  if (!startup) throw notFound("Startup not found");
  return startup;
}

export async function getPublicStartup(slug: string): Promise<PublicStartupView> {
  const startup = await findLiveStartup(slug);
  const founders = await foundersOf([startup]);
  const mentorships = await MentorshipModel.find({ startupId: startup._id, state: "accepted" }).select("mentorId");
  const mentors = await MentorModel.find({ _id: { $in: mentorships.map((m) => m.mentorId) } });
  const profile = startup.toObject().profile;
  return {
    ...toCard(startup, founders.get(String(startup._id)) ?? []),
    about: profile.about ?? "",
    problem: profile.problem ?? "",
    solution: profile.solution ?? "",
    sector: profile.sector ?? "",
    foundedOn: profile.foundedOn ?? "",
    website: profile.website ?? "",
    links: (profile.links ?? []).map((l) => ({ label: l.label ?? "", url: l.url ?? "" })),
    extraSections: (profile.extraSections ?? []).map((s) => ({ heading: s.heading ?? "", body: s.body ?? "" })),
    incubatedAt: startup.incubatedAt.toISOString(),
    mentors: mentors.map((m) => ({
      name: m.name,
      designation: m.designation,
      department: m.department ?? "",
      photo: m.photo ?? "",
    })),
  };
}

// --- Connect requests ---------------------------------------------------------------------------------------------

const toConnectView = (request: InstanceType<typeof ConnectRequestModel>): ConnectRequestView => ({
  id: String(request._id),
  message: request.message,
  wantsToJoin: request.wantsToJoin,
  wantsToMentor: request.wantsToMentor,
  contact: request.toObject().contact as ConnectRequestView["contact"],
  status: request.status,
  createdAt: request.createdAt.toISOString(),
});

export async function sendConnectRequest(user: UserDocument, slug: string, input: ConnectRequestInput) {
  if (isAdmin(user)) throw forbidden("Use the admin area to contact startups");
  const startup = await findLiveStartup(slug);
  if (await StartupMemberModel.exists({ startupId: startup._id, userId: user._id })) {
    throw conflict("You are on this startup's team");
  }
  const since = new Date(now().getTime() - DAY);
  if (await ConnectRequestModel.exists({ startupId: startup._id, senderId: user._id, createdAt: { $gt: since } })) {
    throw conflict("You have already written to this founder today. They will contact you if interested.");
  }
  if (
    (await ConnectRequestModel.countDocuments({ senderId: user._id, createdAt: { $gt: since } })) >= CONNECT_DAILY_LIMIT
  ) {
    throw conflict("You have sent the most messages allowed for today. Please try again tomorrow.");
  }
  const { message, wantsToJoin, wantsToMentor, ...contact } = input;
  await ConnectRequestModel.create({
    startupId: startup._id,
    senderId: user._id,
    message,
    wantsToJoin,
    wantsToMentor,
    contact,
  });

  const interest = [wantsToJoin && "wants to join", wantsToMentor && "wants to mentor"].filter(Boolean).join(" and ");
  const notice = {
    type: "connect_request" as const,
    title: `New message for ${startup.profile.name} from ${contact.name}`,
    body: interest ? `${contact.name} ${interest}.` : message.slice(0, 140),
  };
  // The founder's team and the incubation centre both get it (a startup the admin listed may have no team yet).
  await notifyTeam(startup._id, { ...notice, link: dashboardLink(startup, "connect") });
  await notifications.notifyAdmins({ ...notice, link: adminStartupLink(startup, "connect") });
}

export async function listConnectRequests({ startup }: StartupAccess, status?: ConnectStatus) {
  const requests = await ConnectRequestModel.find({ startupId: startup._id, ...(status ? { status } : {}) })
    .sort({ createdAt: -1 })
    .limit(200);
  return requests.map(toConnectView);
}

export async function setConnectStatus({ startup }: StartupAccess, id: string, status: ConnectStatus) {
  const request = Types.ObjectId.isValid(id)
    ? await ConnectRequestModel.findOne({ _id: id, startupId: startup._id })
    : null;
  if (!request) throw notFound("Message not found");
  request.status = status;
  await request.save();
  return toConnectView(request);
}
