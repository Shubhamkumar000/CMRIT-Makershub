import { z } from "zod";
import { pageNumber, withoutDefaults } from "./validation.js";

// Events and hackathons. The admin creates one as a draft, publishes it (it appears on the home page, soonest first),
// can edit everything at any time (e.g. swap the poster for "Winners announced" and fill in the results), and
// archives it to take it off the home page. Events are never deleted. Registration is an external form for now.

export const EVENT_TYPES = ["Hackathon", "Workshop", "Talk", "Competition", "Bootcamp", "Meetup", "Other"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_STATUSES = ["draft", "published", "archived"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_MODES = ["in_person", "online", "hybrid"] as const;
export type EventMode = (typeof EVENT_MODES)[number];
export const EVENT_MODE_LABELS: Record<EventMode, string> = {
  in_person: "In person",
  online: "Online",
  hybrid: "Hybrid",
};

export const MAX_EVENT_PHOTOS = 6;

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);
const link = (label: string) =>
  z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(500, `${label} is too long`)
        .regex(/^https?:\/\/\S+$/i, `${label} must be a full link starting with https://`),
    ])
    .default("");
const instant = (label: string) => z.iso.datetime({ offset: true, error: `Choose the ${label}` });

const eventFields = {
  title: text("Name", 120).min(3, "Give the event a name"),
  type: z.enum(EVENT_TYPES, { error: "Choose the type of event" }).default("Other"),
  // One or two lines for the card.
  summary: text("Card text", 240).min(10, "Write a line or two for the card (at least 10 characters)"),
  posterUrl: link("Poster"),
  photos: z
    .array(z.string().trim().max(500))
    .max(MAX_EVENT_PHOTOS, `Add at most ${MAX_EVENT_PHOTOS} photos`)
    .default([]),
  startsAt: instant("start date and time"),
  endsAt: instant("end date and time"),
  mode: z.enum(EVENT_MODES).default("in_person"),
  venue: text("Venue", 160).default(""),
  // A MakerSpace room the event takes place in. While the event runs, members can't book the room, and if the room
  // has a fault the recommendation engine weighs the event (and may suggest another room).
  roomId: z.string().max(40).nullable().default(null),
  // Expected number of people (helps pick a big enough room if it has to move).
  expectedAttendance: z
    .number({ error: "Expected attendance must be a number" })
    .int("Use a whole number")
    .min(1)
    .max(100_000)
    .nullable()
    .default(null),
  // Everything about the event, shown on its page.
  description: text("Details", 10_000).default(""),
  prizes: text("Prizes", 2000).default(""),
  eligibility: text("Who can take part", 1000).default(""),
  teamSize: text("Team size", 60).default(""),
  contactName: text("Contact name", 100).default(""),
  contactInfo: text("Contact phone or email", 120).default(""),
  registrationUrl: link("Registration link"),
  // After this the registration button shows "Registration closed". Empty = until the event ends.
  registrationDeadline: z.union([z.literal(""), instant("registration deadline")]).default(""),
  // Filled in after the event: winners, results, highlights.
  results: text("Results", 5000).default(""),
};

const eventRules = <T extends { startsAt?: string; endsAt?: string; registrationDeadline?: string }>(
  value: T,
  ctx: z.RefinementCtx,
) => {
  if (value.startsAt && value.endsAt && new Date(value.endsAt) < new Date(value.startsAt)) {
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The event must end after it starts" });
  }
  if (value.registrationDeadline && value.endsAt && new Date(value.registrationDeadline) > new Date(value.endsAt)) {
    ctx.addIssue({
      code: "custom",
      path: ["registrationDeadline"],
      message: "Registration must close before the event ends",
    });
  }
};

export const eventSchema = z.object(eventFields).superRefine(eventRules);
export type EventInput = z.output<typeof eventSchema>;
// Only the fields sent are changed.
export const updateEventSchema = z.object(withoutDefaults(eventFields)).partial().superRefine(eventRules);
export type UpdateEventInput = z.output<typeof updateEventSchema>;

export const eventStatusSchema = z.object({ status: z.enum(EVENT_STATUSES, { error: "Invalid status" }) });

export const adminEventsQuerySchema = z.object({
  status: z.enum(EVENT_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminEventsQuery = z.output<typeof adminEventsQuerySchema>;
export const ADMIN_EVENTS_PAGE_SIZE = 30;

// Where an event stands right now (from its dates), shown on cards.
export type EventPhase = "upcoming" | "live" | "ended";
export const eventPhaseOf = (event: { startsAt: string; endsAt: string }, now = Date.now()): EventPhase => {
  if (now < new Date(event.startsAt).getTime()) return "upcoming";
  if (now <= new Date(event.endsAt).getTime()) return "live";
  return "ended";
};
export const isRegistrationOpen = (
  event: { registrationUrl: string; registrationDeadline: string; endsAt: string },
  now = Date.now(),
) =>
  Boolean(event.registrationUrl) &&
  now <= Math.min(new Date(event.registrationDeadline || event.endsAt).getTime(), new Date(event.endsAt).getTime());

export type EventView = EventInput & {
  id: string;
  roomName: string | null;
  slug: string;
  status: EventStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
