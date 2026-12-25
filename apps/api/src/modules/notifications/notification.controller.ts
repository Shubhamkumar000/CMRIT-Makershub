import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as notificationService from "./notification.service.js";

type IdParams = { id: string };

export async function list(req: Request, res: Response) {
  const before = typeof req.query.before === "string" ? req.query.before : undefined;
  res.json(await notificationService.listForUser(currentUser(req)._id, before));
}

export async function unreadCount(req: Request, res: Response) {
  res.json({ unreadCount: await notificationService.countUnread(currentUser(req)._id) });
}

export async function markRead(req: Request<IdParams>, res: Response) {
  res.json({ notification: await notificationService.setRead(currentUser(req)._id, req.params.id, true) });
}

export async function markUnread(req: Request<IdParams>, res: Response) {
  res.json({ notification: await notificationService.setRead(currentUser(req)._id, req.params.id, false) });
}

export async function markAllRead(req: Request, res: Response) {
  await notificationService.markAllRead(currentUser(req)._id);
  res.json({ message: "All notifications marked as read", unreadCount: 0 });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await notificationService.deleteOwn(currentUser(req)._id, req.params.id);
  res.json({ message: "Notification deleted" });
}
