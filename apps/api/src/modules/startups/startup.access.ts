import type { Actor, ActorRole, StartupViewerRole } from "@makershub/shared";
import { Types } from "mongoose";
import { config } from "../../config/env.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { MentorModel, MentorshipModel } from "../mentors/mentor.model.js";
import * as notifications from "../notifications/notification.service.js";
import type { NotificationInput } from "../notifications/notification.service.js";
import { isAdmin, type UserDocument } from "../users/user.model.js";
import { StartupMemberModel, StartupModel, type StartupDocument } from "./startup.model.js";

// Who may do what on a startup. Access is worked out on the server for every request:
// - team members (founder, co-founders, members) from their membership;
// - mentors from an accepted mentorship (matched by the account's email);
// - the admin always.
// To anyone else a startup's dashboard does not exist (404), so its existence is not revealed.

export const TEAM: StartupViewerRole[] = ["founder", "cofounder", "member"];
export const TEAM_AND_ADMIN: StartupViewerRole[] = [...TEAM, "admin"];
export const EVERYONE: StartupViewerRole[] = [...TEAM, "mentor", "admin"];
export const FOUNDERS: StartupViewerRole[] = ["founder", "cofounder"];

// Whether the account has shown it owns its email. Invites and mentor requests are addressed to an email, so they
// may only be acted on by an account that owns it. Until email verification is switched on (it needs working email)
// the address on the account is trusted.
export const ownsEmail = (user: UserDocument) => user.emailVerified || !config.requireEmailVerification;

// The mentor profile that belongs to this account, if any.
export async function mentorProfileFor(user: UserDocument) {
  if (isAdmin(user) || !ownsEmail(user)) return null;
  return MentorModel.findOne({ email: user.email.toLowerCase(), archived: false });
}

export async function findStartup(ref: string): Promise<StartupDocument> {
  const startup = Types.ObjectId.isValid(ref)
    ? await StartupModel.findById(ref)
    : await StartupModel.findOne({ slug: ref.toLowerCase() });
  if (!startup) throw notFound("Startup not found");
  return startup;
}

export type StartupAccess = { startup: StartupDocument; role: StartupViewerRole; user: UserDocument };

export async function viewerRoleOf(user: UserDocument, startup: StartupDocument): Promise<StartupViewerRole | null> {
  if (isAdmin(user)) return "admin";
  const member = await StartupMemberModel.findOne({ startupId: startup._id, userId: user._id });
  if (member) return member.role as StartupViewerRole;
  const mentor = await mentorProfileFor(user);
  if (mentor) {
    const mentorship = await MentorshipModel.exists({
      startupId: startup._id,
      mentorId: mentor._id,
      state: "accepted",
    });
    if (mentorship) return "mentor";
  }
  return null;
}

// Loads a startup the user may act on with one of the allowed roles. 404 if they have no access at all, 403 if
// they can see it but not do this.
export async function accessStartup(
  user: UserDocument,
  ref: string,
  allowed: StartupViewerRole[] = EVERYONE,
): Promise<StartupAccess> {
  const startup = await findStartup(ref);
  const role = await viewerRoleOf(user, startup);
  if (!role) throw notFound("Startup not found");
  if (!allowed.includes(role)) throw forbidden("You can't do this for this startup");
  return { startup, role, user };
}

// Discontinued startups are read-only for the team (history stays visible).
export function assertActive(startup: StartupDocument) {
  if (startup.status === "discontinued") throw forbidden("This startup has been discontinued");
}

// A discontinued startup's dashboard is read-only for its team; the incubation centre can still write (e.g. a
// message about reactivating it).
export function assertTeamCanWrite(access: { startup: StartupDocument; role: StartupViewerRole }) {
  if (access.role !== "admin") assertActive(access.startup);
}

export const actorFor = (user: UserDocument, role: StartupViewerRole | ActorRole): Actor => ({
  userId: String(user._id),
  name: isAdmin(user) ? "Incubation centre" : user.name,
  role: role as ActorRole,
});

// Stored form of an actor (userId as an ObjectId).
export const storedActor = (actor: Actor) => ({
  userId: actor.userId ? new Types.ObjectId(actor.userId) : null,
  name: actor.name,
  role: actor.role,
});

export const toActor = (stored: { userId?: Types.ObjectId | null; name: string; role: string }): Actor => ({
  userId: stored.userId ? String(stored.userId) : null,
  name: stored.name,
  role: stored.role as ActorRole,
});

export const dashboardLink = (startup: Pick<StartupDocument, "slug">, section = "") =>
  `/startup/${startup.slug}${section ? `/${section}` : ""}`;
export const adminStartupLink = (startup: Pick<StartupDocument, "_id">, section = "") =>
  `/admin/startups/${startup._id}${section ? `?tab=${section}` : ""}`;

// Notifies every team member (except the one who acted).
export async function notifyTeam(startupId: Types.ObjectId, input: NotificationInput, exceptUserId?: Types.ObjectId) {
  const members = await StartupMemberModel.find({ startupId }).select("userId");
  await Promise.all(
    members
      .filter((m) => !exceptUserId || !m.userId.equals(exceptUserId))
      .map((m) => notifications.notifyUser(m.userId, input)),
  );
}
