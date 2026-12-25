import {
  adminTicketsQuerySchema,
  adminUpdateTicketSchema,
  createTicketSchema,
  reopenTicketSchema,
  ticketCommentSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin, requireMember } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as tickets from "./ticket.controller.js";

export const ticketRouter = Router();

ticketRouter.post("/", authenticate, requireMember, validateBody(createTicketSchema), tickets.create);
ticketRouter.get("/mine", authenticate, requireMember, tickets.listMine);
ticketRouter.get("/", authenticate, requireAdmin, validateQuery(adminTicketsQuerySchema), tickets.listAll);
// Reporter or admin.
ticketRouter.get("/:id", authenticate, tickets.get);
ticketRouter.post("/:id/comments", authenticate, validateBody(ticketCommentSchema), tickets.comment);
ticketRouter.post("/:id/reopen", authenticate, requireMember, validateBody(reopenTicketSchema), tickets.reopen);
ticketRouter.get("/:id/impact", authenticate, requireAdmin, tickets.impact);
ticketRouter.patch("/:id", authenticate, requireAdmin, validateBody(adminUpdateTicketSchema), tickets.update);
ticketRouter.delete("/:id", authenticate, requireAdmin, tickets.remove);
