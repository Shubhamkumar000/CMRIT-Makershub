import { z } from "zod";
import { requiredString } from "./validation.js";

export const TICKET_STATUSES = ["open", "in-progress", "resolved"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const createTicketSchema = z.object({
  equipment: requiredString("Equipment is required"),
  title: requiredString("Title is required"),
  description: requiredString("Description is required"),
  priority: z.enum(TICKET_PRIORITIES, { error: "Invalid priority" }).optional(),
});
export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const updateTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES, { error: "Invalid status" }),
  assignedTo: z.string().trim().optional(),
});
export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>;
