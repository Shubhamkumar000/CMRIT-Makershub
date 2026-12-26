import { z } from "zod";
import { objectId, pageNumber } from "./validation.js";

// open → in-progress → resolved. The reporter can reopen a resolved ticket for TICKET_REOPEN_DAYS days;
// after that it closes on its own. The admin can also close a ticket directly (duplicate, not an issue).
export const TICKET_STATUSES = ["open", "in-progress", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

// Not set by members. Left empty until the admin (and later the recommendation engine) sets it.
export const TICKET_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_REOPEN_DAYS = 7;
export const MAX_TICKET_PHOTOS = 3;
export const ADMIN_TICKETS_PAGE_SIZE = 50;

export const createTicketSchema = z
  .object({
    // A catalogue item, or null for something not in the catalogue (then `location` says where).
    itemId: objectId("Pick what the issue is about").nullable().default(null),
    location: z.string().trim().max(160, "Location must be at most 160 characters").default(""),
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title must be at most 120 characters"),
    description: z
      .string({ error: "Describe the issue" })
      .trim()
      .min(10, "Describe the issue in at least 10 characters")
      .max(2000, "Description must be at most 2000 characters"),
    photos: z
      .array(z.url({ error: "Invalid photo" }).max(500), { error: "Invalid photos" })
      .max(MAX_TICKET_PHOTOS, `Attach at most ${MAX_TICKET_PHOTOS} photos`)
      .default([]),
  })
  .refine((value) => value.itemId !== null || value.location.length > 0, {
    path: ["location"],
    message: "Say where the issue is",
  });
export type CreateTicketInput = z.output<typeof createTicketSchema>;

export const ticketCommentSchema = z.object({
  body: z
    .string({ error: "Write a message" })
    .trim()
    .min(1, "Write a message")
    .max(2000, "Message must be at most 2000 characters"),
});
export type TicketCommentInput = z.output<typeof ticketCommentSchema>;

export const reopenTicketSchema = z.object({
  reason: z
    .string({ error: "Say why the issue is not fixed" })
    .trim()
    .min(3, "Say why the issue is not fixed")
    .max(1000, "Reason must be at most 1000 characters"),
});
export type ReopenTicketInput = z.output<typeof reopenTicketSchema>;

export const adminUpdateTicketSchema = z
  .object({
    status: z.enum(TICKET_STATUSES, { error: "Invalid status" }),
    assignedTo: z.string().trim().max(120, "Assignee must be at most 120 characters"),
    // Optional message to the reporter, posted as a comment with the change.
    note: z.string().trim().max(2000, "Note must be at most 2000 characters"),
  })
  .partial()
  .refine(
    (value) => value.status !== undefined || value.assignedTo !== undefined || Boolean(value.note),
    "Nothing to update",
  );
export type AdminUpdateTicketInput = z.output<typeof adminUpdateTicketSchema>;

export const adminTicketsQuerySchema = z.object({
  // "active" = open or in progress.
  status: z.enum([...TICKET_STATUSES, "active"]).optional(),
  itemId: objectId("Invalid item").optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminTicketsQuery = z.output<typeof adminTicketsQuerySchema>;

// --- API responses ---------------------------------------------------------------------------------------------------

export type TicketActor = { id: string | null; name: string; role: "member" | "admin" | "system" };

export type TicketComment = { id: string; author: TicketActor; body: string; createdAt: string };

export type TicketHistoryEntry = {
  at: string;
  by: TicketActor;
  action: "created" | "status" | "assigned" | "reopened" | "auto-closed";
  from: string | null;
  to: string | null;
};

export type TicketSummary = {
  id: string;
  reference: string;
  title: string;
  item: { id: string | null; name: string; category: string; location: string } | null;
  location: string;
  status: TicketStatus;
  priority: TicketPriority | null;
  assignedTo: string;
  reporter: { id: string; name: string; email: string };
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

export type TicketView = TicketSummary & {
  description: string;
  photos: string[];
  comments: TicketComment[];
  history: TicketHistoryEntry[];
  // Reporter only: until when a resolved ticket can be reopened.
  reopenableUntil: string | null;
  canReopen: boolean;
  canComment: boolean;
};

// Admin only. Confirmed bookings in the next hours that use the broken item or the room/item it sits in.
// The starting point for the recommendation engine (see docs/decisions/0008).
export type TicketImpact = {
  horizonHours: number;
  affectedItems: Array<{ id: string; name: string }>;
  bookings: Array<{
    id: string;
    invoiceNumber: string;
    itemId: string;
    itemName: string;
    customerName: string;
    customerPhone: string;
    startsAt: string;
    endsAt: string;
  }>;
};
