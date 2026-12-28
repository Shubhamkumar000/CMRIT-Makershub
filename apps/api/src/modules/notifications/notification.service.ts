import {
  NOTIFICATIONS_PAGE_SIZE,
  type NotificationPage,
  type NotificationType,
  type NotificationView,
} from "@makershub/shared";
import { Types } from "mongoose";
import { now } from "../../lib/clock.js";
import { notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { UserModel } from "../users/user.model.js";
import { NOTIFICATION_RETENTION_DAYS, NotificationModel, type NotificationDocument } from "./notification.model.js";

export type NotificationInput = {
  type: NotificationType;
  title: string;
  body?: string;
  // In-app path the notification opens.
  link?: string;
};

const toDocument = (userId: Types.ObjectId, input: NotificationInput) => ({
  userId,
  type: input.type,
  title: input.title.slice(0, 200),
  body: (input.body ?? "").slice(0, 500),
  link: input.link ?? null,
  expiresAt: new Date(now().getTime() + NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000),
});

const toView = (doc: NotificationDocument): NotificationView => ({
  id: String(doc._id),
  type: doc.type ?? "system",
  title: doc.title,
  body: doc.body ?? "",
  link: doc.link ?? null,
  read: doc.read ?? false,
  createdAt: doc.createdAt.toISOString(),
});

// Notifications never fail the action that caused them: a failure is logged and the request carries on.
export async function notifyUser(userId: Types.ObjectId, input: NotificationInput) {
  try {
    await NotificationModel.create(toDocument(userId, input));
  } catch (error) {
    logger.error({ err: error, type: input.type }, "Failed to notify user");
  }
}

// Every admin account gets its own copy, so each admin's read state is their own.
export async function notifyAdmins(input: NotificationInput) {
  try {
    const admins = await UserModel.find({ accountType: "admin" }).select("_id");
    if (admins.length > 0) await NotificationModel.insertMany(admins.map((admin) => toDocument(admin._id, input)));
  } catch (error) {
    logger.error({ err: error, type: input.type }, "Failed to notify admins");
  }
}

export const countUnread = (userId: Types.ObjectId) => NotificationModel.countDocuments({ userId, read: false });

// Newest first, NOTIFICATIONS_PAGE_SIZE at a time. `before` is the id of the last notification already shown.
export async function listForUser(userId: Types.ObjectId, before?: string): Promise<NotificationPage> {
  const filter: Record<string, unknown> = { userId };
  if (before && Types.ObjectId.isValid(before)) filter._id = { $lt: new Types.ObjectId(before) };

  const [docs, unreadCount] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ _id: -1 })
      .limit(NOTIFICATIONS_PAGE_SIZE + 1),
    countUnread(userId),
  ]);
  const page = docs.slice(0, NOTIFICATIONS_PAGE_SIZE);
  return {
    notifications: page.map(toView),
    unreadCount,
    nextCursor: docs.length > NOTIFICATIONS_PAGE_SIZE ? String(page[page.length - 1]!._id) : null,
  };
}

export async function setRead(userId: Types.ObjectId, id: string, read: boolean) {
  const doc = Types.ObjectId.isValid(id)
    ? await NotificationModel.findOneAndUpdate({ _id: id, userId }, { $set: { read } }, { returnDocument: "after" })
    : null;
  if (!doc) throw notFound("Notification not found");
  return toView(doc);
}

export const markAllRead = (userId: Types.ObjectId) =>
  NotificationModel.updateMany({ userId, read: false }, { $set: { read: true } });

export async function deleteOwn(userId: Types.ObjectId, id: string) {
  const doc = Types.ObjectId.isValid(id) ? await NotificationModel.findOneAndDelete({ _id: id, userId }) : null;
  if (!doc) throw notFound("Notification not found");
}
