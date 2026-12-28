import { z } from "zod";
import { email, withoutDefaults } from "./validation.js";

// Faculty (and other) mentors, listed by the admin. Their profiles are shown only to incubated startups' teams.
// A mentor answers requests from their own account: the account whose email matches the mentor's email.

export const EXPERTISE_SUGGESTIONS = [
  "AI / ML",
  "Data science",
  "Web & mobile",
  "Cloud & DevOps",
  "Cybersecurity",
  "IoT",
  "Embedded systems",
  "Robotics",
  "Electronics & VLSI",
  "Mechanical design",
  "3D printing & fabrication",
  "Energy & sustainability",
  "Agritech",
  "Healthtech",
  "Edtech",
  "Fintech",
  "Product management",
  "UI / UX design",
  "Marketing & sales",
  "Finance & fundraising",
  "Legal & IP",
  "Operations",
] as const;

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);
const optionalUrl = (label: string) =>
  z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .regex(/^https?:\/\/\S+$/i, `${label} must be a link`)
        .max(500),
    ])
    .default("");

export const mentorSchema = z.object({
  name: text("Name", 100).min(2, "Name is required"),
  email: z.string({ error: "Enter a valid email" }).trim().toLowerCase().max(200).pipe(email("Enter a valid email")),
  photo: optionalUrl("Photo"),
  designation: text("Designation", 100).min(2, "Designation is required"),
  department: text("Department", 100).default(""),
  expertise: z
    .array(text("Expertise", 40).min(1))
    .min(1, "Add at least one area of expertise")
    .max(12, "Add at most 12 areas")
    .transform((values) => [...new Set(values)]),
  bio: text("Bio", 2000).default(""),
  pastWork: text("Past work", 3000).default(""),
  links: z
    .array(
      z.object({
        label: text("Link name", 40).min(1),
        url: z
          .string()
          .trim()
          .regex(/^https?:\/\/\S+$/i)
          .max(500),
      }),
    )
    .max(5)
    .default([]),
  // How many startups the mentor can guide at once.
  capacity: z.number({ error: "Enter a number" }).int().min(1, "At least 1").max(20, "At most 20").default(3),
  available: z.boolean().default(true),
});
export type MentorInput = z.output<typeof mentorSchema>;
// Only the fields sent are changed (no defaults are filled in).
export const updateMentorSchema = z
  .object(withoutDefaults(mentorSchema.shape))
  .partial()
  .extend({ archived: z.boolean().optional() });
export type UpdateMentorInput = { [K in keyof MentorInput]?: MentorInput[K] } & { archived?: boolean };

export type MentorView = Omit<MentorInput, "email"> & {
  id: string;
  activeStartups: number;
  hasSpace: boolean;
  // Admin view only.
  email?: string;
  archived?: boolean;
  linkedAccount?: boolean;
};

// requested → accepted (mentor assigned) / declined. The founder can withdraw a request; either side (or the admin)
// can end an accepted mentorship.
export const MENTORSHIP_STATES = ["requested", "accepted", "declined", "withdrawn", "ended"] as const;
export type MentorshipState = (typeof MENTORSHIP_STATES)[number];
export const MENTORSHIP_STATE_LABELS: Record<MentorshipState, string> = {
  requested: "Request sent",
  accepted: "Mentor",
  declined: "Declined",
  withdrawn: "Withdrawn",
  ended: "Ended",
};
export const MAX_OPEN_MENTOR_REQUESTS = 3;

export const mentorRequestSchema = z.object({
  mentorId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a mentor"),
  note: text("Note", 1500).min(20, "Introduce your startup and say why this mentor (at least 20 characters)"),
});
export const mentorshipResponseSchema = z.object({
  accept: z.boolean({ error: "Accept or decline" }),
  note: text("Note", 1500).default(""),
});
export const endMentorshipSchema = z.object({ reason: text("Reason", 1500).default("") });

export type MentorMatch = { mentorId: string; reason: string; score: number };
export type MentorMatchesView = {
  status: "ready" | "pending" | "basic";
  // "ai": suggested by the AI; "basic": matched on expertise only (AI not available yet).
  source: "ai" | "basic";
  matches: (MentorMatch & { mentor: MentorView })[];
};

export type MentorshipView = {
  id: string;
  state: MentorshipState;
  note: string;
  responseNote: string;
  mentor: MentorView;
  startup: { id: string; slug: string; name: string; tagline: string; logo: string };
  requestedBy: string;
  createdAt: string;
  respondedAt: string | null;
  endedAt: string | null;
};
