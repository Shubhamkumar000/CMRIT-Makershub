import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as notificationService from "./notification.service.js";

export async function list(req: Request, res: Response) {
  res.json({ notifications: await notificationService.listRecentForUser(currentUser(req)._id) });
}

export async function markRead(req: Request, res: Response) {
  await notificationService.markAllRead(currentUser(req)._id);
  res.json({ message: "Notifications marked as read" });
}

export async function unreadCount(req: Request, res: Response) {
  res.json({ unreadCount: await notificationService.countUnread(currentUser(req)._id) });
}

export async function remove(req: Request<{ id: string }>, res: Response) {
  await notificationService.deleteOwn(currentUser(req)._id, req.params.id);
  res.json({ message: "Notification deleted successfully" });
}
