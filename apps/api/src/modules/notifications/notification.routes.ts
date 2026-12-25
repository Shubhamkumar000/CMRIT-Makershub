import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import * as notifications from "./notification.controller.js";

export const notificationRouter = Router();

notificationRouter.use(authenticate);
notificationRouter.get("/", notifications.list);
notificationRouter.patch("/mark-read", notifications.markRead);
notificationRouter.get("/unread-count", notifications.unreadCount);
notificationRouter.delete("/:id", notifications.remove);
