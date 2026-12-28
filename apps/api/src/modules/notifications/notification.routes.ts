import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import * as notifications from "./notification.controller.js";

export const notificationRouter = Router();

notificationRouter.use(authenticate);
notificationRouter.get("/", notifications.list);
notificationRouter.get("/unread-count", notifications.unreadCount);
notificationRouter.post("/read-all", notifications.markAllRead);
notificationRouter.post("/:id/read", notifications.markRead);
notificationRouter.post("/:id/unread", notifications.markUnread);
notificationRouter.delete("/:id", notifications.remove);
