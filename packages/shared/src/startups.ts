import { z } from "zod";
import { PRODUCT_STAGES } from "./application-forms.js";
import { addDays, isDateKey, makerspaceDateKey, weekdayOf } from "./schedule.js";
import { email, pageNumber } from "./validation.js";

// A startup exists once the admin incubates an application. Ideas and running companies get the same startup.
// incubating → graduated (stays as an alumni startup, still on the feed) or discontinued (off the feed).
export const STARTUP_STATUSES = ["incubating", "graduated", "discontinued"] as const;
export type StartupStatus = (typeof STARTUP_STATUSES)[number];
export const STARTUP_STATUS_LABELS: Record<StartupStatus, string> = {
  incubating: "Incubating",
  graduated: "Alumni",
  discontinued: "Discontinued",
};

export const STARTUP_STAGES = [...PRODUCT_STAGES, "Scaling"] as const;
export type StartupStage = (typeof STARTUP_STAGES)[number];

// The founder (who applied) manages the team; co-founders and members get the same dashboard.
export const MEMBER_ROLES = ["founder", "cofounder", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  founder: "Founder",
  cofounder: "Co-founder",
  member: "Team member",
};
export const INVITABLE_ROLES = ["cofounder", "member"] as const;
// The admin can also invite the founder of a startup they added directly (it has no founder account yet).
export const ADMIN_INVITABLE_ROLES = ["founder", "cofounder", "member"] as const;
export const INVITE_VALID_DAYS = 14;

export const INVITE_STATUSES = ["pending", "accepted", "declined", "revoked"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

// --- Founder tag -------------------------------------------------------------------------------------------------

// "Student · CMRIT", "Faculty · CMRIT", or the founder's own institution. Worked out from the account, never typed.
export const founderTagOf = (founder: { accountType?: string | null; institution?: string | null }) => {
  if (founder.accountType === "student") return "Student · CMRIT";
  if (founder.accountType === "faculty") return "Faculty · CMRIT";
  return founder.institution?.trim() || "Independent";
};
export type FounderKind = "student" | "faculty" | "other";
export const founderKindOf = (accountType?: string | null): FounderKind =>
  accountType === "student" ? "student" : accountType === "faculty" ? "faculty" : "other";

// --- Public profile and feed -------------------------------------------------------------------------------------

export const MAX_STARTUP_MEDIA = 10;
export const MAX_EXTRA_SECTIONS = 8;
export const MAX_PROFILE_LINKS = 6;
export const MAX_PITCH_VIDEO_SECONDS = 120;
export const MAX_VIDEO_MB = 100;

const httpsUrl = (label: string) =>
  z
    .string({ error: `${label} must be a link` })
    .trim()
    .max(500, `${label} is too long`)
    .regex(/^https?:\/\/\S+$/i, `${label} must be a link starting with http:// or https://`);
const optionalUrl = (label: string) => z.union([z.literal(""), httpsUrl(label)]).default("");
const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);

export const MEDIA_KINDS = ["video", "image"] as const;
export const mediaItemSchema = z.object({
  kind: z.enum(MEDIA_KINDS, { error: "Invalid media" }),
  url: httpsUrl("Media"),
  // Video cover image; created by the storage service.
  posterUrl: optionalUrl("Cover image"),
  // Seconds, for videos (reported by the storage service after upload).
  duration: z.number().min(0).max(36_000).nullable().default(null),
});
export type MediaItem = z.output<typeof mediaItemSchema>;

export const startupProfileSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(2, "Name is required").max(80, "Name is too long"),
  tagline: text("Tagline", 120).default(""),
  logo: optionalUrl("Logo"),
  about: text("About", 2000).default(""),
  problem: text("Problem", 1500).default(""),
  solution: text("Solution", 1500).default(""),
  stage: z.enum(STARTUP_STAGES, { error: "Choose a stage" }).default("Idea"),
  sector: text("Sector", 60).default(""),
  // "YYYY-MM"
  foundedOn: z
    .string()
    .trim()
    .regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/, "Choose a month")
    .default(""),
  website: optionalUrl("Website"),
  links: z
    .array(z.object({ label: text("Link name", 40).min(1, "Name the link"), url: httpsUrl("Link") }))
    .max(MAX_PROFILE_LINKS, `Add at most ${MAX_PROFILE_LINKS} links`)
    .default([]),
  extraSections: z
    .array(
      z.object({
        heading: text("Heading", 80).min(1, "Give the section a heading"),
        body: text("Section text", 2000).min(1, "Write something in the section"),
      }),
    )
    .max(MAX_EXTRA_SECTIONS, `Add at most ${MAX_EXTRA_SECTIONS} sections`)
    .default([]),
  media: z
    .array(mediaItemSchema)
    .max(MAX_STARTUP_MEDIA, `Add at most ${MAX_STARTUP_MEDIA} photos and videos`)
    .default([]),
});
export type StartupProfileInput = z.output<typeof startupProfileSchema>;
export type StartupProfile = StartupProfileInput;

// Problems that stop a profile from being sent for feed approval (the profile itself can still be saved).
export const feedReadinessProblems = (profile: StartupProfile): string[] => {
  const problems: string[] = [];
  if (profile.media.length === 0 || profile.media[0]!.kind !== "video") {
    problems.push("Add a pitch video as the first slide: you explaining your startup.");
  }
  if (!profile.tagline) problems.push("Add a tagline.");
  if (profile.about.length < 40) problems.push("Write a few lines about your startup (at least 40 characters).");
  return problems;
};

// draft → pending (sent for approval) → live. A rejected profile goes back to the founder with a reason. Once a
// profile has been approved, later edits go live straight away; the admin can hide a startup at any time.
export const FEED_STATUSES = ["draft", "pending", "live", "rejected"] as const;
export type FeedStatus = (typeof FEED_STATUSES)[number];

export const feedModerationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: text("Reason", 1000).min(3, "Say what needs to change") }),
  z.object({ action: z.literal("hide"), reason: text("Reason", 1000).min(3, "Say why it is hidden") }),
  z.object({ action: z.literal("unhide") }),
]);
export type FeedModerationInput = z.output<typeof feedModerationSchema>;

export const feedVisibilitySchema = z.object({ visible: z.boolean({ error: "Choose shown or hidden" }) });

export const FEED_PAGE_SIZE = 8;
export const feedQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  kind: z.enum(["student", "faculty", "other"]).optional(),
  // Shuffles the order within a day, the same for everyone that day.
  seed: z.string().max(40).optional(),
});

// The feed card and the public startup page.
export type FeedFounder = { name: string; tag: string; kind: FounderKind };
export type FeedCard = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  // The start of "about", for the card on wide screens.
  excerpt: string;
  logo: string;
  media: MediaItem[];
  founders: FeedFounder[];
  stage: StartupStage;
  status: StartupStatus;
};
export type FeedPage = { startups: FeedCard[]; nextCursor: string | null };
export type PublicStartupView = FeedCard & {
  about: string;
  problem: string;
  solution: string;
  sector: string;
  foundedOn: string;
  website: string;
  links: { label: string; url: string }[];
  extraSections: { heading: string; body: string }[];
  incubatedAt: string;
  mentors: { name: string; designation: string; department: string; photo: string }[];
};

// --- Startups the admin adds directly ------------------------------------------------------------------------------

// For startups already at the centre before the platform (no application, maybe no founder account yet). The listed
// founders are shown on the feed until founders join with their own accounts.
export const listedFounderSchema = z.object({
  name: text("Founder name", 100).min(2, "Enter the founder's name"),
  kind: z.enum(["student", "faculty", "other"], { error: "Choose student, faculty or other" }),
  institution: text("Institution", 120).default(""),
});
export type ListedFounder = z.output<typeof listedFounderSchema>;
export const listedFounderTag = (f: ListedFounder) =>
  f.kind === "student" ? "Student · CMRIT" : f.kind === "faculty" ? "Faculty · CMRIT" : f.institution || "Independent";

export const adminCreateStartupSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(2, "Name is required").max(80, "Name is too long"),
  tagline: text("Tagline", 120).default(""),
  about: text("About", 2000).default(""),
  sector: text("Sector", 60).default(""),
  stage: z.enum(STARTUP_STAGES).default("Prototype"),
  foundedOn: z
    .string()
    .trim()
    .regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/, "Choose a month")
    .default(""),
  website: optionalUrl("Website"),
  founders: z.array(listedFounderSchema).min(1, "Add at least one founder").max(6),
  // Invites this person to the dashboard as the founder (optional; can be done later from the Team tab).
  founderEmail: z
    .union([z.literal(""), z.string().trim().toLowerCase().max(200).pipe(email("Enter a valid email"))])
    .default(""),
  // Admin-added startups go on the feed without the approval step.
  showOnFeed: z.boolean().default(true),
  extraSections: z
    .array(z.object({ heading: text("Heading", 80).min(1), body: text("Text", 2000).min(1) }))
    .max(MAX_EXTRA_SECTIONS)
    .default([]),
});
export type AdminCreateStartupInput = z.output<typeof adminCreateStartupSchema>;
export const listedFoundersUpdateSchema = z.object({ founders: z.array(listedFounderSchema).max(6) });

// --- Connect requests ("Say something to the founder") ----------------------------------------------------------

export const CONNECT_STATUSES = ["new", "contacted", "archived"] as const;
export type ConnectStatus = (typeof CONNECT_STATUSES)[number];
export const CONNECT_DAILY_LIMIT = 10;

export const connectRequestSchema = z.object({
  message: z
    .string({ error: "Write a message" })
    .trim()
    .min(10, "Write at least 10 characters")
    .max(2000, "Message must be at most 2000 characters"),
  wantsToJoin: z.boolean({ error: "Answer whether you want to join" }),
  wantsToMentor: z.boolean({ error: "Answer whether you want to mentor" }),
  name: text("Name", 100).min(1, "Name is required"),
  institution: text("Institution", 120).min(1, "Institution or company is required"),
  designation: text("Designation", 100).min(1, "Designation is required"),
  place: text("Place", 100).min(1, "Place is required"),
  phone: text("Phone", 20).regex(/^[+\d][\d\s-]{6,19}$/, "Enter a valid phone number"),
  email: z.string({ error: "Enter a valid email" }).trim().max(200).pipe(email("Enter a valid email")),
});
export type ConnectRequestInput = z.output<typeof connectRequestSchema>;
export const connectStatusSchema = z.object({ status: z.enum(CONNECT_STATUSES, { error: "Invalid status" }) });

export type ConnectRequestView = {
  id: string;
  message: string;
  wantsToJoin: boolean;
  wantsToMentor: boolean;
  contact: { name: string; institution: string; designation: string; place: string; phone: string; email: string };
  status: ConnectStatus;
  createdAt: string;
};

// --- Team ---------------------------------------------------------------------------------------------------------

export const inviteMemberSchema = z.object({
  email: z.string({ error: "Enter a valid email" }).trim().toLowerCase().max(200).pipe(email("Enter a valid email")),
  role: z.enum(ADMIN_INVITABLE_ROLES, { error: "Choose a role" }),
  title: text("Title", 60).default(""),
});
export type InviteMemberInput = z.output<typeof inviteMemberSchema>;

export const updateMemberSchema = z.object({
  role: z.enum(INVITABLE_ROLES, { error: "Choose a role" }).optional(),
  title: text("Title", 60).optional(),
});

export type MemberView = {
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  title: string;
  tag: string;
  joinedAt: string;
};
export type InviteView = {
  id: string;
  email: string;
  role: MemberRole;
  title: string;
  status: InviteStatus;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
};
// An invite as the invited person sees it.
export type MyInviteView = {
  id: string;
  startup: { id: string; name: string; tagline: string; logo: string };
  role: MemberRole;
  title: string;
  invitedBy: string;
  createdAt: string;
};

// --- Progress updates ---------------------------------------------------------------------------------------------

export const UPDATE_TYPES = ["weekly", "monthly", "daily"] as const;
export type UpdateType = (typeof UPDATE_TYPES)[number];

// The Monday (IST) of the week containing a date key.
export const weekStartOf = (dateKey: string) => addDays(dateKey, -((weekdayOf(dateKey) + 6) % 7));
export const currentWeekStart = (at: Date) => weekStartOf(makerspaceDateKey(at));
export const currentMonth = (at: Date) => makerspaceDateKey(at).slice(0, 7);
export const isMonthKey = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

const metricSchema = z.object({ label: text("Metric name", 40).min(1, "Name the metric"), value: text("Value", 40) });

export const progressUpdateSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("weekly"),
    // Monday of the week, YYYY-MM-DD.
    period: z.string().refine((v) => isDateKey(v) && weekStartOf(v) === v, "Choose a week"),
    done: text("What you did", 3000).min(10, "Say what you did this week (at least 10 characters)"),
    next: text("Plan", 3000).min(5, "Say what you plan next week"),
    blockers: text("Blockers", 2000).default(""),
    hours: z.number().int().min(0).max(168).nullable().default(null),
    metrics: z.array(metricSchema).max(5).default([]),
  }),
  z.object({
    type: z.literal("monthly"),
    period: z.string().refine(isMonthKey, "Choose a month"),
    summary: text("Summary", 4000).min(20, "Summarise the month (at least 20 characters)"),
    milestones: text("Milestones", 3000).default(""),
    wins: text("Wins", 3000).default(""),
    challenges: text("Challenges", 3000).default(""),
    helpNeeded: text("Help needed", 2000).default(""),
    metrics: z.array(metricSchema).max(8).default([]),
  }),
  z.object({
    type: z.literal("daily"),
    period: z.string().refine(isDateKey, "Choose a day"),
    note: text("Note", 2000).min(3, "Write a short note"),
  }),
]);
export type ProgressUpdateInput = z.output<typeof progressUpdateSchema>;

export const commentSchema = z.object({
  body: z.string({ error: "Write a comment" }).trim().min(1, "Write a comment").max(2000, "Comment is too long"),
});

export type ActorRole = "founder" | "cofounder" | "member" | "mentor" | "admin" | "applicant" | "partner";
export const ACTOR_ROLE_LABELS: Record<ActorRole, string> = {
  founder: "Founder",
  cofounder: "Co-founder",
  member: "Team member",
  mentor: "Mentor",
  admin: "Admin",
  applicant: "Applicant",
  partner: "MSME partner",
};
export type Actor = { userId: string | null; name: string; role: ActorRole };

export type ProgressUpdateView = {
  id: string;
  type: UpdateType;
  period: string;
  fields: Record<string, unknown>;
  author: Actor;
  comments: { id: string; author: Actor; body: string; createdAt: string }[];
  createdAt: string;
  updatedAt: string;
};

// --- Milestones ---------------------------------------------------------------------------------------------------

export const MILESTONE_STATUSES = ["planned", "in_progress", "done"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export const milestoneSchema = z.object({
  title: text("Title", 120).min(2, "Give the milestone a title"),
  description: text("Description", 2000).default(""),
  targetDate: z.union([z.literal(""), z.string().refine(isDateKey, "Choose a date")]).default(""),
  status: z.enum(MILESTONE_STATUSES).default("planned"),
});
export type MilestoneInput = z.output<typeof milestoneSchema>;
export type MilestoneView = MilestoneInput & { id: string; doneAt: string | null; createdAt: string };

// --- Budget (a record kept by the startup; the incubation centre gives no money) ---------------------------------

export const BUDGET_KINDS = ["inflow", "outflow"] as const;
export type BudgetKind = (typeof BUDGET_KINDS)[number];
export const INFLOW_CATEGORIES = [
  "Own money",
  "Grant",
  "Competition prize",
  "Investment",
  "Revenue",
  "Loan",
  "Other",
] as const;
export const OUTFLOW_CATEGORIES = [
  "Product & development",
  "Hardware & materials",
  "Marketing",
  "Operations",
  "Legal & compliance",
  "Salaries & stipends",
  "Travel & events",
  "Software & tools",
  "Other",
] as const;

export const budgetEntrySchema = z
  .object({
    kind: z.enum(BUDGET_KINDS, { error: "Choose money in or money out" }),
    amount: z
      .number({ error: "Enter an amount" })
      .int("Use whole rupees")
      .min(1, "Enter an amount")
      .max(10_000_000_000),
    date: z.string().refine(isDateKey, "Choose a date"),
    title: text("Title", 120).min(2, "Say what it was"),
    category: z.string({ error: "Choose a category" }),
    // Who paid or was paid (grant body, vendor, investor).
    party: text("From / to", 120).default(""),
    note: text("Note", 1000).default(""),
    receiptUrl: optionalUrl("Receipt"),
  })
  .refine(
    (entry) => (entry.kind === "inflow" ? INFLOW_CATEGORIES : OUTFLOW_CATEGORIES).includes(entry.category as never),
    { path: ["category"], message: "Choose a category" },
  );
export type BudgetEntryInput = z.output<typeof budgetEntrySchema>;
export type BudgetEntryView = BudgetEntryInput & { id: string; addedBy: Actor; createdAt: string };
export type BudgetSummary = {
  totalIn: number;
  totalOut: number;
  balance: number;
  byCategory: { kind: BudgetKind; category: string; amount: number }[];
  byMonth: { month: string; inflow: number; outflow: number }[];
};

// --- Messages between the startup and the incubation centre ------------------------------------------------------

export const messageSchema = z.object({
  body: z.string({ error: "Write a message" }).trim().min(1, "Write a message").max(4000, "Message is too long"),
});
export type StartupMessageView = {
  id: string;
  side: "startup" | "admin";
  author: Actor;
  body: string;
  createdAt: string;
};

// --- Lifecycle ----------------------------------------------------------------------------------------------------

export const discontinueRequestSchema = z.object({
  reason: text("Reason", 2000).min(10, "Tell the incubation centre why (at least 10 characters)"),
});
export const adminStartupStatusSchema = z.object({
  status: z.enum(STARTUP_STATUSES, { error: "Choose a status" }),
  reason: text("Reason", 2000).default(""),
});
export const discontinueDecisionSchema = z.object({
  approve: z.boolean({ error: "Approve or decline" }),
  note: text("Note", 2000).default(""),
});
export const adminNotesSchema = z.object({ adminNotes: text("Notes", 10_000) });
// What the founders want from a mentor (used to suggest mentors; seen by the team, mentors' matching and the admin).
export const mentorNeedsSchema = z.object({ mentorNeeds: text("What you want from a mentor", 1000) });

export const ADMIN_STARTUPS_PAGE_SIZE = 30;
export const adminStartupsQuerySchema = z.object({
  status: z.enum(STARTUP_STATUSES).optional(),
  attention: z.enum(["feed_pending", "update_overdue", "unread", "discontinue_requested"]).optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminStartupsQuery = z.output<typeof adminStartupsQuerySchema>;

// --- Dashboard views ----------------------------------------------------------------------------------------------

export type StartupViewerRole = MemberRole | "mentor" | "admin";

export type StartupSummaryView = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logo: string;
  stage: StartupStage;
  status: StartupStatus;
  founderName: string;
  founderTag: string;
  feedStatus: FeedStatus;
  feedHidden: boolean;
  lastWeeklyUpdate: string | null;
  weeklyUpdateOverdue: boolean;
  unreadMessages: number;
  newConnectRequests: number;
  discontinueRequested: boolean;
  mentorCount: number;
  incubatedAt: string;
};

export type StartupView = StartupSummaryView & {
  viewerRole: StartupViewerRole;
  profile: StartupProfile;
  feed: {
    status: FeedStatus;
    founderHidden: boolean;
    adminHidden: boolean;
    adminHiddenReason: string;
    rejectionReason: string;
    approvedAt: string | null;
    submittedAt: string | null;
  };
  applicationId: string | null;
  // Founders shown on the feed for startups added by the admin, until founders join.
  listedFounders: ListedFounder[];
  hasFounderAccount: boolean;
  discontinueRequest: { reason: string; requestedBy: string; requestedAt: string } | null;
  statusReason: string;
  currentWeek: string;
  currentMonth: string;
  weeklyUpdateDue: boolean;
  monthlyUpdateDue: boolean;
  // Team and admin only.
  mentorNeeds?: string;
  // Admin only.
  adminNotes?: string;
};
