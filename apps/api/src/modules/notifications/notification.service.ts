import type { Types } from "mongoose";
import { notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { UserModel } from "../users/user.model.js";
import { NotificationModel } from "./notification.model.js";

const RECENT_LIMIT = 50;

type NotificationInput = { message: string; type: string; ticketId?: Types.ObjectId };

export const listRecentForUser = (userId: Types.ObjectId) =>
  NotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(RECENT_LIMIT);

export const countUnread = (userId: Types.ObjectId) => NotificationModel.countDocuments({ userId, read: false });

export const markAllRead = (userId: Types.ObjectId) =>
  NotificationModel.updateMany({ userId, read: false }, { read: true });

export async function deleteOwn(userId: Types.ObjectId, id: string) {
  const notification = await NotificationModel.findOneAndDelete({ _id: id, userId });
  if (!notification) throw notFound("Notification not found");
}

// Creates a notification for one user. Errors propagate to the caller.
export const notifyUser = (userId: Types.ObjectId, input: NotificationInput) =>
  NotificationModel.create({ userId, ...input });

// Best effort: notifies every admin; a failure is logged and never fails the caller's request.
// KNOWN ISSUE (Phase 3.1): notifications without a ticket, or with types outside NOTIFICATION_TYPES,
// fail validation here and are silently dropped.
export async function notifyAdmins(input: NotificationInput) {
  try {
    const admins = await UserModel.find({ role: "admin" }).select("_id");
    if (admins.length > 0) {
      await NotificationModel.insertMany(admins.map((admin) => ({ userId: admin._id, ...input })));
    }
  } catch (error) {
    logger.error({ err: error, type: input.type }, "Failed to notify admins");
  }
}

// Best effort: like notifyAdmins, for a single user.
export async function notifyUserSafely(userId: Types.ObjectId, input: NotificationInput) {
  try {
    await notifyUser(userId, input);
  } catch (error) {
    logger.error({ err: error, type: input.type }, "Failed to notify user");
  }
}

export const deleteForTicket = (ticketId: string) => NotificationModel.deleteMany({ ticketId });
