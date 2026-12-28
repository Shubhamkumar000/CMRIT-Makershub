import {
  adminEventsQuerySchema,
  eventSchema,
  eventStatusSchema,
  updateEventSchema,
  type AdminEventsQuery,
} from "@makershub/shared";
import { Router, type Request } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as events from "./event.service.js";

export const eventRouter = Router();
type Params = { id: string };
const admin = [authenticate, requireAdmin];

// Public: published events (the home page) and one event's page.
eventRouter.get("/", async (_req, res) => {
  res.json({ events: await events.listPublicEvents() });
});
eventRouter.get("/public/:id", async (req: Request<Params>, res) => {
  res.json({ event: await events.getPublicEvent(req.params.id) });
});

// Admin.
eventRouter.get("/admin", ...admin, validateQuery(adminEventsQuerySchema), async (req, res) => {
  res.json(await events.listEventsForAdmin(req.query as unknown as AdminEventsQuery));
});
eventRouter.get("/admin/:id", ...admin, async (req: Request<Params>, res) => {
  res.json({ event: await events.getEventForAdmin(req.params.id) });
});
eventRouter.post("/", ...admin, validateBody(eventSchema), async (req, res) => {
  const event = await events.createEvent(req.body, req.query.publish === "true");
  res.status(201).json({ message: event.status === "published" ? "Event published" : "Draft saved", event });
});
eventRouter.patch("/:id", ...admin, validateBody(updateEventSchema), async (req: Request<Params>, res) => {
  res.json({ message: "Event saved", event: await events.updateEvent(req.params.id, req.body) });
});
eventRouter.delete("/:id", ...admin, async (req: Request<Params>, res) => {
  await events.deleteEvent(req.params.id);
  res.json({ message: "Event deleted" });
});
eventRouter.post("/:id/status", ...admin, validateBody(eventStatusSchema), async (req: Request<Params>, res) => {
  res.json({ event: await events.setEventStatus(req.params.id, req.body.status) });
});
