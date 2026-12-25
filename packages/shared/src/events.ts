import { z } from "zod";
import { numeric, optionalNonEmptyString, requiredString } from "./validation.js";

export const EVENT_STATUSES = ["upcoming", "ongoing", "completed", "cancelled"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const createEventSchema = z.object({
  title: requiredString("Title is required"),
  description: requiredString("Description is required"),
  date: requiredString("Date is required"),
  time: requiredString("Time is required"),
  venue: requiredString("Venue is required"),
  image: z.string().optional(),
  organizer: z.string().optional(),
  maxAttendees: numeric("Max attendees must be a number").optional(),
});
export type CreateEventInput = z.infer<typeof createEventSchema>;

export const updateEventSchema = z.object({
  title: optionalNonEmptyString("Title cannot be empty"),
  description: optionalNonEmptyString("Description cannot be empty"),
  date: optionalNonEmptyString("Date cannot be empty"),
  time: optionalNonEmptyString("Time cannot be empty"),
  venue: optionalNonEmptyString("Venue cannot be empty"),
  image: z.string().optional(),
  organizer: z.string().optional(),
  status: z.enum(EVENT_STATUSES, { error: "Invalid event status" }).optional(),
  maxAttendees: numeric("Max attendees must be a number").optional(),
  currentAttendees: numeric("Current attendees must be a number").optional(),
});
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
