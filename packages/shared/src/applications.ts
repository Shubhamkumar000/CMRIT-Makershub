import { z } from "zod";
import {
  answersSchema,
  APPLICATION_TRACKS,
  type ApplicationAnswers,
  type ApplicationTrack,
} from "./application-forms.js";
import { pageNumber } from "./validation.js";

// submitted → in_review → meeting_scheduled → incubated, or rejected / on_hold at any point before a decision.
// The applicant can withdraw until there is a decision. A meeting can be scheduled more than once.
export const APPLICATION_STATUSES = [
  "submitted",
  "in_review",
  "meeting_scheduled",
  "on_hold",
  "incubated",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const FINAL_APPLICATION_STATUSES: readonly ApplicationStatus[] = ["incubated", "rejected", "withdrawn"];
// A person may have only one application that is not final.
export const ACTIVE_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  "submitted",
  "in_review",
  "meeting_scheduled",
  "on_hold",
];
export const isFinalApplicationStatus = (status: ApplicationStatus) => FINAL_APPLICATION_STATUSES.includes(status);

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: "Submitted",
  in_review: "In review",
  meeting_scheduled: "Meeting scheduled",
  on_hold: "On hold",
  incubated: "Incubated",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

// Statuses the admin sets by hand. "meeting_scheduled" follows from scheduling a meeting, "incubated" from the
// Incubate action and "withdrawn" from the applicant.
export const ADMIN_SETTABLE_STATUSES = ["in_review", "on_hold", "rejected"] as const;
export type AdminSettableStatus = (typeof ADMIN_SETTABLE_STATUSES)[number];

const longText = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

export const AI_CONSENT_TEXT =
  "To help reviewers, your answers (without your name and contact details) are summarised by an AI service.";

// The applicant has seen AI_CONSENT_TEXT before submitting.
const consent = z.literal(true, { error: "Please confirm before submitting" });

export const submitApplicationSchema = z.discriminatedUnion(
  "track",
  [
    z.object({ track: z.literal("startup"), answers: answersSchema("startup"), consent }),
    z.object({ track: z.literal("idea"), answers: answersSchema("idea"), consent }),
  ],
  { error: "Choose a startup or an idea application" },
);
export type SubmitApplicationInput = { track: ApplicationTrack; answers: ApplicationAnswers; consent: true };

// Editing is allowed while the application is still "submitted" (review has not started). The answers are validated
// against the application's own track by the API.
export const updateApplicationAnswersSchema = z.object({
  answers: z.record(z.string(), z.record(z.string(), z.unknown()), { error: "Answers are required" }),
});

export const withdrawApplicationSchema = z.object({ reason: longText("Reason", 1000).default("") });
export type WithdrawApplicationInput = z.output<typeof withdrawApplicationSchema>;

export const adminSetApplicationStatusSchema = z.object({
  status: z.enum(ADMIN_SETTABLE_STATUSES, { error: "Choose a status" }),
  // Shown to the applicant with the status change.
  messageToApplicant: longText("Message", 2000).default(""),
  // Seen by admins only.
  internalNote: longText("Note", 2000).default(""),
});
export type AdminSetApplicationStatusInput = z.output<typeof adminSetApplicationStatusSchema>;

export const adminApplicationNoteSchema = z.object({
  body: z.string({ error: "Write a note" }).trim().min(1, "Write a note").max(2000, "Note is too long"),
});

export const incubateApplicationSchema = z.object({
  // Defaults to the name in the application.
  startupName: z.string().trim().max(80, "Name must be at most 80 characters").default(""),
  messageToApplicant: longText("Message", 2000).default(""),
});
export type IncubateApplicationInput = z.output<typeof incubateApplicationSchema>;

export const ADMIN_APPLICATIONS_PAGE_SIZE = 30;
export const adminApplicationsQuerySchema = z.object({
  status: z.enum([...APPLICATION_STATUSES, "active"]).optional(),
  track: z.enum(APPLICATION_TRACKS).optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminApplicationsQuery = z.output<typeof adminApplicationsQuerySchema>;

// --- AI summary -------------------------------------------------------------------------------------------------

export const SUMMARY_SECTION_KEYS = [
  "problem",
  "solution",
  "uniqueness",
  "evidence",
  "team",
  "market",
  "business",
  "needs",
] as const;
export type SummarySectionKey = (typeof SUMMARY_SECTION_KEYS)[number];
export const SUMMARY_SECTION_TITLES: Record<SummarySectionKey, string> = {
  problem: "Problem",
  solution: "Solution",
  uniqueness: "What's unique",
  evidence: "Evidence so far",
  team: "Team & commitment",
  market: "Market & competition",
  business: "Business model",
  needs: "What they need from us",
};

export const SIGNAL_KEYS = ["problemClarity", "evidence", "team", "progress"] as const;
export const SIGNAL_LABELS: Record<(typeof SIGNAL_KEYS)[number], string> = {
  problemClarity: "Problem clarity",
  evidence: "Evidence",
  team: "Team",
  progress: "Progress",
};

// A point in the summary, with the answers it is based on ("section.field" keys), so the admin can check it.
const summaryPoint = z.object({ text: z.string(), sources: z.array(z.string()) });

// What the AI returns. Kept flat and simple so the model can follow it exactly.
export const applicationSummarySchema = z.object({
  oneLiner: z.string(),
  sections: z.array(z.object({ key: z.enum(SUMMARY_SECTION_KEYS), points: z.array(summaryPoint) })),
  strengths: z.array(summaryPoint),
  gaps: z.array(summaryPoint),
  questions: z.array(z.string()),
  signals: z.array(
    z.object({ key: z.enum(SIGNAL_KEYS), level: z.enum(["low", "medium", "high"]), reason: z.string() }),
  ),
});
export type ApplicationSummary = z.infer<typeof applicationSummarySchema>;

export const INSIGHT_STATUSES = ["pending", "ready", "failed", "disabled"] as const;
export type InsightStatus = (typeof INSIGHT_STATUSES)[number];

export type ApplicationSummaryView = {
  status: InsightStatus;
  summary: ApplicationSummary | null;
  model: string | null;
  generatedAt: string | null;
  error: string | null;
};

// --- Views --------------------------------------------------------------------------------------------------------

export type ApplicationEvent = {
  at: string;
  action: "submitted" | "edited" | "status" | "meeting" | "incubated" | "withdrawn" | "note";
  status: ApplicationStatus | null;
  by: string;
  // Shown to the applicant.
  message: string;
  // Admin view only.
  internalNote?: string;
};

export type ApplicantView = {
  id: string;
  name: string;
  email: string;
  phone: string;
  accountType: string | null;
  institution: string;
};

export type ApplicationSummaryRow = {
  id: string;
  reference: string;
  track: ApplicationTrack;
  ventureName: string;
  pitch: string;
  status: ApplicationStatus;
  applicant: Pick<ApplicantView, "name" | "accountType" | "institution">;
  aiStatus: InsightStatus;
  createdAt: string;
  updatedAt: string;
};

export type ApplicationView = {
  id: string;
  reference: string;
  track: ApplicationTrack;
  ventureName: string;
  answers: ApplicationAnswers;
  status: ApplicationStatus;
  statusLabel: string;
  canEdit: boolean;
  canWithdraw: boolean;
  startupId: string | null;
  startupSlug: string | null;
  events: ApplicationEvent[];
  createdAt: string;
  updatedAt: string;
  // Admin view only.
  applicant?: ApplicantView;
  summary?: ApplicationSummaryView;
};
