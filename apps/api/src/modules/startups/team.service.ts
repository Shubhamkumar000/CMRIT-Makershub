import {
  founderTagOf,
  INVITE_VALID_DAYS,
  MEMBER_ROLE_LABELS,
  type InviteMemberInput,
  type InviteView,
  type MemberRole,
  type MemberView,
  type MyInviteView,
} from "@makershub/shared";
import { Types } from "mongoose";
import { config } from "../../config/env.js";
import { now } from "../../lib/clock.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { sendNoticeEmail } from "../../lib/mailer.js";
import * as notifications from "../notifications/notification.service.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import { assertActive, dashboardLink, notifyTeam, ownsEmail, type StartupAccess } from "./startup.access.js";
import { StartupInviteModel, StartupMemberModel, StartupModel } from "./startup.model.js";
import { refreshSearchText } from "./startup.service.js";

const DAY = 24 * 60 * 60 * 1000;

export async function listMembers(startupId: Types.ObjectId): Promise<MemberView[]> {
  const members = await StartupMemberModel.find({ startupId }).sort({ joinedAt: 1 });
  const users = await UserModel.find({ _id: { $in: members.map((m) => m.userId) } }).select(
    "name email accountType institution",
  );
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const order: Record<MemberRole, number> = { founder: 0, cofounder: 1, member: 2 };
  return members
    .map((m) => {
      const user = byId.get(String(m.userId));
      return {
        userId: String(m.userId),
        name: user?.name ?? "Former member",
        email: user?.email ?? "",
        role: m.role as MemberRole,
        title: m.title ?? "",
        tag: user ? founderTagOf(user) : "",
        joinedAt: m.joinedAt.toISOString(),
      };
    })
    .sort((a, b) => order[a.role] - order[b.role]);
}

const toInviteView = (invite: InstanceType<typeof StartupInviteModel>): InviteView => ({
  id: String(invite._id),
  email: invite.email,
  role: invite.role as MemberRole,
  title: invite.title ?? "",
  status: invite.status,
  invitedBy: invite.invitedBy,
  createdAt: invite.createdAt.toISOString(),
  expiresAt: invite.expiresAt.toISOString(),
});

export async function getTeam(access: StartupAccess) {
  const [members, invites] = await Promise.all([
    listMembers(access.startup._id),
    access.role === "founder" || access.role === "admin"
      ? StartupInviteModel.find({ startupId: access.startup._id, status: "pending", expiresAt: { $gt: now() } }).sort({
          createdAt: -1,
        })
      : Promise.resolve([]),
  ]);
  return { members, invites: invites.map(toInviteView) };
}

// Checked before anything is created (e.g. a startup the admin adds with its founder's email).
export async function assertCanJoinTeams(email: string) {
  const existingUser = await UserModel.findOne({ email: email.toLowerCase() });
  if (existingUser && isAdmin(existingUser)) throw conflict("The admin account can't join a team");
  return existingUser;
}

export async function inviteMember({ startup, user, role }: StartupAccess, input: InviteMemberInput) {
  assertActive(startup);
  // The founder role is only for a startup the admin added, until its founder joins.
  if (input.role === "founder") {
    if (role !== "admin") throw forbidden("Only the incubation centre can invite a founder");
    if (startup.founderId) throw conflict("This startup already has a founder");
  }
  const existingUser = await assertCanJoinTeams(input.email);
  if (existingUser && (await StartupMemberModel.exists({ startupId: startup._id, userId: existingUser._id }))) {
    throw conflict(`${existingUser.name} is already on the team`);
  }
  if (
    await StartupInviteModel.exists({
      startupId: startup._id,
      email: input.email,
      status: "pending",
      expiresAt: { $gt: now() },
    })
  ) {
    throw conflict("This person has already been invited. They can accept it after logging in.");
  }

  const invite = await StartupInviteModel.create({
    startupId: startup._id,
    email: input.email,
    role: input.role,
    title: input.title,
    invitedById: user._id,
    invitedBy: user.name,
    expiresAt: new Date(now().getTime() + INVITE_VALID_DAYS * DAY),
  });

  const roleLabel = MEMBER_ROLE_LABELS[input.role].toLowerCase();
  if (existingUser) {
    await notifications.notifyUser(existingUser._id, {
      type: "startup_invite",
      title: `${user.name} invited you to join ${startup.profile.name}`,
      body: `As ${roleLabel}. Accept the invite to see the startup dashboard.`,
      link: "/invites",
    });
  }
  await sendNoticeEmail({
    to: input.email,
    recipientName: existingUser?.name ?? "there",
    subject: `Join ${startup.profile.name} on CMRIT MakerSpace`,
    paragraphs: [
      `${user.name} has invited you to join ${startup.profile.name} as ${roleLabel}. ${startup.profile.name} is incubated at the CMRIT Incubation Centre.`,
      existingUser
        ? "Log in with this email address and accept the invite."
        : "Create an account with this email address (or log in if you already have one), then accept the invite.",
      `The invite is valid for ${INVITE_VALID_DAYS} days.`,
    ],
    action: { label: "Open the invite", url: `${config.appUrl}/invites` },
  });
  return toInviteView(invite);
}

export async function revokeInvite({ startup }: StartupAccess, inviteId: string) {
  const invite = Types.ObjectId.isValid(inviteId)
    ? await StartupInviteModel.findOne({ _id: inviteId, startupId: startup._id, status: "pending" })
    : null;
  if (!invite) throw notFound("Invite not found");
  invite.status = "revoked";
  invite.respondedAt = now();
  await invite.save();
}

export async function updateMember(
  { startup }: StartupAccess,
  userId: string,
  input: { role?: "cofounder" | "member"; title?: string },
) {
  const member = Types.ObjectId.isValid(userId)
    ? await StartupMemberModel.findOne({ startupId: startup._id, userId })
    : null;
  if (!member) throw notFound("Team member not found");
  if (member.role === "founder" && input.role) throw conflict("The founder's role can't be changed");
  if (input.role) member.role = input.role;
  if (input.title !== undefined) member.title = input.title;
  await member.save();
  return listMembers(startup._id);
}

// The founder (or the admin) removes someone; a member can remove themselves (leave the team).
export async function removeMember(access: StartupAccess, userId: string) {
  const { startup, user, role } = access;
  const leaving = String(user._id) === userId;
  if (!leaving && role !== "founder" && role !== "admin") throw forbidden("Only the founder can remove team members");
  const member = Types.ObjectId.isValid(userId)
    ? await StartupMemberModel.findOne({ startupId: startup._id, userId })
    : null;
  if (!member) throw notFound("Team member not found");
  if (member.role === "founder") throw conflict("The founder can't be removed from the team");
  await member.deleteOne();
  if (!leaving) {
    await notifications.notifyUser(member.userId, {
      type: "startup_member",
      title: `You were removed from ${startup.profile.name}`,
    });
  }
}

// --- The invited person's side ------------------------------------------------------------------------------------

async function pendingInvitesFor(user: UserDocument) {
  if (isAdmin(user)) return [];
  return StartupInviteModel.find({
    email: user.email.toLowerCase(),
    status: "pending",
    expiresAt: { $gt: now() },
  }).sort({
    createdAt: -1,
  });
}

export async function listMyInvites(user: UserDocument): Promise<MyInviteView[]> {
  const invites = await pendingInvitesFor(user);
  const startups = await StartupModel.find({
    _id: { $in: invites.map((i) => i.startupId) },
    status: { $ne: "discontinued" },
  });
  const byId = new Map(startups.map((s) => [String(s._id), s]));
  return invites
    .filter((i) => byId.has(String(i.startupId)))
    .map((invite) => {
      const startup = byId.get(String(invite.startupId))!;
      return {
        id: String(invite._id),
        startup: {
          id: String(startup._id),
          name: startup.profile.name,
          tagline: startup.profile.tagline ?? "",
          logo: startup.profile.logo ?? "",
        },
        role: invite.role as MemberRole,
        title: invite.title ?? "",
        invitedBy: invite.invitedBy,
        createdAt: invite.createdAt.toISOString(),
      };
    });
}

export async function respondToInvite(user: UserDocument, inviteId: string, accept: boolean) {
  if (isAdmin(user)) throw forbidden("The admin account can't join a team");
  const invite = Types.ObjectId.isValid(inviteId) ? await StartupInviteModel.findById(inviteId) : null;
  if (!invite || invite.email !== user.email.toLowerCase()) throw notFound("Invite not found");
  if (invite.status !== "pending" || invite.expiresAt <= now()) throw conflict("This invite is no longer valid");
  if (accept && !ownsEmail(user)) {
    throw forbidden("Verify your email address first: the invite was sent to it.");
  }
  const startup = await StartupModel.findById(invite.startupId);
  if (!startup || startup.status === "discontinued") throw conflict("This startup is no longer active");

  invite.status = accept ? "accepted" : "declined";
  invite.respondedAt = now();
  await invite.save();
  if (!accept) return { startup: null };

  const alreadyMember = await StartupMemberModel.exists({ startupId: startup._id, userId: user._id });
  // Only one founder, even if two founder invites are accepted at the same moment.
  const becomesFounder =
    invite.role === "founder" &&
    (
      await StartupModel.updateOne(
        { _id: startup._id, founderId: null },
        { $set: { founderId: user._id }, $inc: { __v: 1 } },
      )
    ).modifiedCount === 1;
  if (becomesFounder) {
    // The founder's name becomes searchable in the admin's list.
    const updated = await StartupModel.findById(startup._id);
    if (updated) {
      await refreshSearchText(updated);
      await updated.save();
    }
  }
  if (!alreadyMember) {
    await StartupMemberModel.create({
      startupId: startup._id,
      userId: user._id,
      role: invite.role === "founder" && !becomesFounder ? "cofounder" : invite.role,
      title: invite.title,
      joinedAt: now(),
    });
    await notifyTeam(
      startup._id,
      {
        type: "startup_member",
        title: `${user.name} joined ${startup.profile.name}`,
        body: `As ${MEMBER_ROLE_LABELS[invite.role as MemberRole].toLowerCase()}`,
        link: dashboardLink(startup, "team"),
      },
      user._id,
    );
  }
  return { startup: { id: String(startup._id), slug: startup.slug, name: startup.profile.name } };
}
