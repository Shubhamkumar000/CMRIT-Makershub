import { ADMIN_USERS_PAGE_SIZE, type AdminUsersQuery, type SetUserStatusInput } from "@makershub/shared";
import { Types, type QueryFilter } from "mongoose";
import { badRequest, notFound } from "../../lib/errors.js";
import { escapeRegex } from "../../lib/regex.js";
import { revokeAllSessions } from "../auth/session.service.js";
import { BookingModel } from "../bookings/booking.model.js";
import { BusinessModel } from "../msme/msme.model.js";
import { ApplicationModel } from "../applications/application.model.js";
import { TicketModel } from "../tickets/ticket.model.js";
import { isAdmin, UserModel, type User } from "../users/user.model.js";

const MAX_SEARCH_TERMS = 5;

type Cursor = { createdAt: Date; id: Types.ObjectId };

const encodeCursor = (createdAt: Date, id: Types.ObjectId) =>
  Buffer.from(JSON.stringify([createdAt.toISOString(), String(id)])).toString("base64url");

const decodeCursor = (value: string): Cursor => {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(value, "base64url").toString()) as [string, string];
    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime()) || !Types.ObjectId.isValid(id)) throw new Error("invalid");
    return { createdAt: date, id: new Types.ObjectId(id) };
  } catch {
    throw badRequest("Invalid page cursor");
  }
};

// Forgiving search: every word typed must appear somewhere in the user's details, in any case and as any
// part of a word, so "singh" finds "Harpreet Singh" and "har sin" finds them too.
const searchFilter = (search: string): QueryFilter<User>[] =>
  search
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_SEARCH_TERMS)
    .map((term) => {
      const regex = new RegExp(escapeRegex(term.toLowerCase()), "i");
      // name/email also cover older accounts whose searchText has not been filled in yet.
      return { $or: [{ searchText: regex }, { name: regex }, { email: regex }] };
    });

const buildFilter = (query: AdminUsersQuery): QueryFilter<User> => {
  // Member accounts only: the admin account is managed through the server configuration.
  const conditions: QueryFilter<User>[] = [{ accountType: { $ne: "admin" } }, { role: { $ne: "admin" } }];
  if (query.search) conditions.push(...searchFilter(query.search));
  if (query.accountType) conditions.push({ accountType: query.accountType });
  if (query.role) conditions.push({ roles: query.role });
  if (query.verified)
    conditions.push(query.verified === "true" ? { emailVerified: true } : { emailVerified: { $ne: true } });
  if (query.status)
    conditions.push(query.status === "blocked" ? { status: "blocked" } : { status: { $ne: "blocked" } });
  return { $and: conditions };
};

// Newest accounts first, one page at a time.
export async function listUsers(query: AdminUsersQuery) {
  const filter = buildFilter(query);
  const page: QueryFilter<User>[] = [filter];
  if (query.cursor) {
    const { createdAt, id } = decodeCursor(query.cursor);
    page.push({ $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: id } }] });
  }

  const [rows, total] = await Promise.all([
    UserModel.find({ $and: page })
      .sort({ createdAt: -1, _id: -1 })
      .limit(ADMIN_USERS_PAGE_SIZE + 1)
      .select("-password -resetPasswordToken -emailVerificationTokenHash"),
    UserModel.countDocuments(filter),
  ]);

  const hasMore = rows.length > ADMIN_USERS_PAGE_SIZE;
  const users = rows.slice(0, ADMIN_USERS_PAGE_SIZE);
  const last = users.at(-1);
  return { users, total, nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id) : null };
}

export async function getUser(id: string) {
  const user = await UserModel.findById(id).select("-password");
  if (!user) throw notFound("User not found");

  const [bookings, tickets, applications, msme] = await Promise.all([
    BookingModel.countDocuments({ userId: user._id }),
    TicketModel.countDocuments({ userId: user._id }),
    ApplicationModel.countDocuments({ userId: user._id }),
    BusinessModel.findOne({ ownerId: user._id }).select("businessName status reference"),
  ]);
  // Same shape as before for the users screen (referenceId).
  const msmeSummary = msme
    ? { businessName: msme.businessName, status: msme.status, referenceId: msme.reference }
    : null;
  return { user, activity: { bookings, tickets, applications, msme: msmeSummary } };
}

export async function setUserStatus(id: string, input: SetUserStatusInput) {
  const user = await UserModel.findById(id);
  if (!user) throw notFound("User not found");
  if (isAdmin(user)) throw badRequest("The admin account cannot be blocked.");

  user.status = input.status;
  user.statusReason = input.status === "blocked" ? (input.reason ?? "") : "";
  user.statusChangedAt = new Date();
  await user.save();
  // Blocking takes effect immediately: every open session ends.
  if (input.status === "blocked") await revokeAllSessions(user._id);
  return user;
}
