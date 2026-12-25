import { createEventSchema, updateEventSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as events from "./event.controller.js";

export const eventRouter = Router();

eventRouter.get("/", events.list);
eventRouter.post("/", authenticate, requireAdmin, validateBody(createEventSchema), events.create);
eventRouter.put("/:id", authenticate, requireAdmin, validateBody(updateEventSchema), events.update);
eventRouter.delete("/:id", authenticate, requireAdmin, events.remove);
