import { createTicketSchema, updateTicketStatusSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin, requireStudentOrMsme } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as tickets from "./ticket.controller.js";

export const ticketRouter = Router();

ticketRouter.post("/", authenticate, requireStudentOrMsme, validateBody(createTicketSchema), tickets.create);
ticketRouter.get("/my-tickets", authenticate, requireStudentOrMsme, tickets.listMine);
ticketRouter.get("/", authenticate, requireAdmin, tickets.listAll);
ticketRouter.patch(
  "/:id/status",
  authenticate,
  requireAdmin,
  validateBody(updateTicketStatusSchema),
  tickets.updateStatus,
);
ticketRouter.delete("/:id", authenticate, requireAdmin, tickets.remove);
