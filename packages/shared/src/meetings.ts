import { z } from "zod";
import type { Actor } from "./startups.js";
import { withoutDefaults } from "./validation.js";

// One meeting record for every kind of meeting: an application review (admin and applicant) or a startup meeting
// (any of the team, its mentors and the incubation centre), or an MSME partner's meeting with the centre. Whoever schedules it picks the participants and pastes
// the Google Meet / Zoom link; "Send" notifies and emails every participant. Notes are shared with the participants
// and the admin, each tagged with its writer's role.

export const MEETING_CONTEXTS = ["application", "startup", "business"] as const;
export type MeetingContext = (typeof MEETING_CONTEXTS)[number];
export const MEETING_STATUSES = ["scheduled", "cancelled"] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];
export const MEETING_MODES = ["online", "in_person"] as const;
export type MeetingMode = (typeof MEETING_MODES)[number];
export const MEETING_KINDS = ["review", "mentor", "admin", "team", "other"] as const;
export type MeetingKind = (typeof MEETING_KINDS)[number];
export const MEETING_KIND_LABELS: Record<MeetingKind, string> = {
  review: "Application review",
  mentor: "Mentor meeting",
  admin: "Incubation centre check-in",
  team: "Team meeting",
  other: "Meeting",
};

// The incubation centre as a participant (any admin can join and see it).
export const ADMIN_PARTICIPANT = "admin";

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

const meetingLink = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .max(500, "Link is too long")
      .regex(/^https:\/\/\S+$/i, "Paste the full meeting link, starting with https://"),
  ])
  .default("");

export const meetingFieldsSchema = z.object({
  title: text("Title", 120).min(3, "Give the meeting a title"),
  kind: z.enum(MEETING_KINDS).default("other"),
  scheduledAt: z.iso.datetime({ offset: true, error: "Choose a date and time" }),
  durationMinutes: z.number({ error: "Choose a duration" }).int().min(10).max(480).default(30),
  mode: z.enum(MEETING_MODES).default("online"),
  link: meetingLink,
  location: text("Place", 160).default(""),
  agenda: text("Agenda", 2000).default(""),
  // User ids, plus ADMIN_PARTICIPANT for the incubation centre.
  participants: z.array(z.string().max(40)).min(1, "Choose who joins").max(20),
});

export const createMeetingSchema = meetingFieldsSchema.refine((m) => m.mode !== "in_person" || m.location, {
  path: ["location"],
  message: "Say where you will meet",
});
export type CreateMeetingInput = z.output<typeof createMeetingSchema>;

// Only the fields sent are changed (no defaults are filled in).
export const updateMeetingSchema = z
  .object(withoutDefaults(meetingFieldsSchema.shape))
  .partial()
  .extend({ status: z.enum(MEETING_STATUSES).optional() })
  .refine((m) => Object.keys(m).length > 0, { message: "Nothing to update" });
export type UpdateMeetingInput = z.output<typeof updateMeetingSchema>;

export const meetingNoteSchema = z.object({
  body: z.string({ error: "Write a note" }).trim().min(1, "Write a note").max(5000, "Note is too long"),
});

export type MeetingParticipantView = { key: string; name: string; role: Actor["role"] };
export type MeetingView = {
  id: string;
  context: MeetingContext;
  applicationId: string | null;
  startupId: string | null;
  startupName: string | null;
  businessId: string | null;
  title: string;
  kind: MeetingKind;
  scheduledAt: string;
  durationMinutes: number;
  mode: MeetingMode;
  link: string;
  location: string;
  agenda: string;
  status: MeetingStatus;
  participants: MeetingParticipantView[];
  createdBy: Actor;
  notes: { id: string; author: Actor; body: string; createdAt: string }[];
  linkSentAt: string | null;
  canEdit: boolean;
  createdAt: string;
};

// Someone who can be invited to a meeting, for the participant picker.
export type MeetingCandidate = { key: string; name: string; role: Actor["role"] };
