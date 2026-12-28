import { z } from "zod";
import { email, pageNumber, withoutDefaults } from "./validation.js";

// MSME partners: established small businesses (registered on the government's Udyam portal) that come to the
// incubation centre for help — labs, faculty expertise, student interns, guidance on schemes.
//
// 1. Anyone fills in "Connect your business" (no account needed).
// 2. The admin reviews it, talks to them, then onboards or declines it.
// 3. Onboarding emails an invitation; the link lets them set a password (or link an existing account).
// 4. They log in with the normal Login and get a business dashboard: support requests (approved by the admin),
//    resources provided, meetings and messages with the incubation centre.

export const ORGANISATION_TYPES = [
  "Proprietorship",
  "Partnership",
  "LLP",
  "Private Limited Company",
  "Public Limited Company",
  "One Person Company",
  "Co-operative",
  "Society / Trust",
  "Hindu Undivided Family",
  "Self Help Group",
  "Other",
] as const;

// Udyam classification (investment in plant & machinery or equipment, and annual turnover), revised 1 April 2025.
export const ENTERPRISE_CATEGORIES = ["Micro", "Small", "Medium"] as const;
export const ENTERPRISE_CATEGORY_HINTS: Record<(typeof ENTERPRISE_CATEGORIES)[number], string> = {
  Micro: "Investment up to ₹2.5 crore, turnover up to ₹10 crore",
  Small: "Investment up to ₹25 crore, turnover up to ₹100 crore",
  Medium: "Investment up to ₹125 crore, turnover up to ₹500 crore",
};
export const MAJOR_ACTIVITIES = ["Manufacturing", "Services", "Trading"] as const;
export const EMPLOYEE_RANGES = ["1–10", "11–50", "51–250", "More than 250"] as const;
export const TURNOVER_RANGES = [
  "Below ₹1 crore",
  "₹1–10 crore",
  "₹10–100 crore",
  "₹100–500 crore",
  "Prefer not to say",
] as const;

export const MSME_SUPPORT_OPTIONS = [
  "Lab & equipment access",
  "Technical expertise",
  "Student interns & projects",
  "Mentorship",
  "Funding & government schemes",
  "Industry connections",
  "IP & compliance",
  "Other",
] as const;
export type MsmeSupportOption = (typeof MSME_SUPPORT_OPTIONS)[number];

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
] as const;

// UDYAM-KR-03-0012345: state code, district code, number.
export const UDYAM_PATTERN = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;
export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be at most ${max} characters`);
const required = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);
const optionalLink = (label: string) =>
  z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(300, `${label} is too long`)
        .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
        .pipe(z.string().regex(/^https?:\/\/[^\s.]+\.\S+$/i, `Enter a valid ${label.toLowerCase()}`)),
    ])
    .default("");
// An Indian mobile or landline (with STD code): 10 digits, optionally after +91 or 0. Spaces and dashes are fine.
const phone = z
  .string({ error: "Phone number is required" })
  .trim()
  .refine((value) => {
    if (!/^\+?[\d\s-]+$/.test(value)) return false;
    const digits = value.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    return /^[2-9]\d{9}$/.test(digits) && !/^(\d)\1+$/.test(digits);
  }, "Enter a 10-digit phone number, e.g. 98765 43210 or 080 2345 6789");
const udyam = z
  .string({ error: "Udyam registration number is required" })
  .trim()
  .toUpperCase()
  .regex(UDYAM_PATTERN, "Enter the Udyam number as on the certificate, e.g. UDYAM-KR-03-0012345");
const gstin = z
  .union([z.literal(""), z.string().trim().toUpperCase().regex(GSTIN_PATTERN, "Enter a valid 15-character GSTIN")])
  .default("");
const year = () =>
  z
    .number({ error: "Enter the year" })
    .int("Enter the year")
    .min(1900, "Enter a valid year")
    .max(new Date().getFullYear(), "The year can't be in the future");

// The business details asked when connecting, and editable later.
const businessFields = {
  businessName: required("Business name", 160),
  udyamNumber: udyam,
  organisationType: z.enum(ORGANISATION_TYPES, { error: "Choose the type of organisation" }),
  enterpriseCategory: z.enum(ENTERPRISE_CATEGORIES, { error: "Choose Micro, Small or Medium" }),
  majorActivity: z.enum(MAJOR_ACTIVITIES, { error: "Choose the main activity" }),
  industry: required("Industry", 120),
  yearEstablished: year(),
  employees: z.enum(EMPLOYEE_RANGES, { error: "Choose the number of employees" }),
  turnover: z.enum(TURNOVER_RANGES, { error: "Choose the annual turnover" }),
  gstin,
  website: optionalLink("Website"),
  city: required("City", 80),
  state: z.enum(INDIAN_STATES, { error: "Choose the state" }),
  address: text("Address", 300).default(""),
  productsServices: required("Products or services", 500),
  description: z
    .string({ error: "Tell us about the business" })
    .trim()
    .min(30, "Tell us about the business (at least 30 characters)")
    .max(2000, "About the business must be at most 2000 characters"),
};
const contactFields = {
  contactName: required("Your name", 100),
  designation: required("Your role", 100),
  email: z.string({ error: "Email is required" }).trim().toLowerCase().max(200).pipe(email("Enter a valid email")),
  phone,
};

export const msmeApplicationSchema = z.object({
  ...contactFields,
  ...businessFields,
  supportOptions: z
    .array(z.enum(MSME_SUPPORT_OPTIONS, { error: "Choose from the list" }))
    .min(1, "Choose at least one kind of support")
    .transform((v) => [...new Set(v)]),
  supportDetails: text("What you need", 2000).default(""),
  howHeard: text("How you heard about us", 200).default(""),
  consent: z.literal(true, { error: "Please confirm before sending" }),
  // Hidden field that people never fill in; bots do.
  company: z.string().max(0, "Something went wrong. Please try again.").default(""),
});
export type MsmeApplicationInput = z.output<typeof msmeApplicationSchema>;

// new → in discussion (the admin has contacted them) → onboarded, or declined.
export const MSME_APPLICATION_STATUSES = ["new", "in_discussion", "onboarded", "declined"] as const;
export type MsmeApplicationStatus = (typeof MSME_APPLICATION_STATUSES)[number];
export const MSME_APPLICATION_STATUS_LABELS: Record<MsmeApplicationStatus, string> = {
  new: "New",
  in_discussion: "In discussion",
  onboarded: "Onboarded",
  declined: "Declined",
};

export const msmeApplicationActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("discuss"), note: text("Note", 2000).default("") }),
  z.object({
    action: z.literal("decline"),
    // Emailed to the business (optional).
    message: text("Message", 2000).default(""),
    note: text("Note", 2000).default(""),
  }),
  z.object({ action: z.literal("onboard"), message: text("Message", 2000).default("") }),
  z.object({ action: z.literal("resend_invite") }),
  z.object({ action: z.literal("note"), note: text("Note", 2000).min(1, "Write a note") }),
]);
export type MsmeApplicationAction = z.output<typeof msmeApplicationActionSchema>;

export const ADMIN_MSME_PAGE_SIZE = 30;
export const adminMsmeApplicationsQuerySchema = z.object({
  status: z.enum([...MSME_APPLICATION_STATUSES, "open"]).optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminMsmeApplicationsQuery = z.output<typeof adminMsmeApplicationsQuerySchema>;

// --- Joining (from the invitation email) ---------------------------------------------------------------------------

export const INVITE_LINK_DAYS = 14;
export const msmeJoinSchema = z.object({
  token: z.string().trim().min(20, "This link is not valid").max(200),
  name: required("Your name", 100),
  password: z
    .string({ error: "Choose a password" })
    .min(8, "Password must be at least 8 characters and include an uppercase letter, a lowercase letter and a number")
    .max(128)
    .regex(/[A-Z]/, "Password must include an uppercase letter")
    .regex(/[a-z]/, "Password must include a lowercase letter")
    .regex(/\d/, "Password must include a number"),
});
export type MsmeJoinInput = z.output<typeof msmeJoinSchema>;
export const msmeClaimSchema = z.object({ token: z.string().trim().min(20).max(200) });

export type MsmeInviteView = {
  businessName: string;
  email: string;
  contactName: string;
  // An account with this email exists: log in with it to accept.
  accountExists: boolean;
};

// --- Business (onboarded MSME) -------------------------------------------------------------------------------------

export const BUSINESS_STATUSES = ["active", "paused", "closed"] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];
export const BUSINESS_STATUS_LABELS: Record<BusinessStatus, string> = {
  active: "Active partner",
  paused: "Paused",
  closed: "Closed",
};

// What the business can change itself. The admin can change everything.
export const updateBusinessSchema = z
  .object(withoutDefaults({ ...contactFields, ...businessFields }))
  .omit({ businessName: true, udyamNumber: true, email: true })
  .partial();
export const adminUpdateBusinessSchema = z
  .object(withoutDefaults({ ...contactFields, ...businessFields }))
  .partial()
  .extend({ status: z.enum(BUSINESS_STATUSES).optional(), adminNotes: text("Notes", 10_000).optional() });
export type UpdateBusinessInput = z.output<typeof adminUpdateBusinessSchema>;

// --- Support requests ("resources needed") -------------------------------------------------------------------------

// requested → approved → in progress → completed, or declined.
export const SUPPORT_REQUEST_STATUSES = ["requested", "approved", "in_progress", "completed", "declined"] as const;
export type SupportRequestStatus = (typeof SUPPORT_REQUEST_STATUSES)[number];
export const SUPPORT_REQUEST_STATUS_LABELS: Record<SupportRequestStatus, string> = {
  requested: "Waiting for approval",
  approved: "Approved",
  in_progress: "In progress",
  completed: "Completed",
  declined: "Declined",
};
export const SUPPORT_REQUEST_PRIORITIES = ["low", "medium", "high"] as const;
export type SupportRequestPriority = (typeof SUPPORT_REQUEST_PRIORITIES)[number];

export const createSupportRequestSchema = z.object({
  category: z.enum(MSME_SUPPORT_OPTIONS, { error: "Choose what you need" }),
  title: required("Title", 140).pipe(z.string().min(5, "Give the request a short title")),
  description: required("Details", 3000).pipe(z.string().min(20, "Describe what you need (at least 20 characters)")),
  neededBy: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")]).default(""),
  priority: z.enum(SUPPORT_REQUEST_PRIORITIES).default("medium"),
});
export type CreateSupportRequestInput = z.output<typeof createSupportRequestSchema>;

export const adminSupportRequestSchema = z
  .object({
    status: z.enum(SUPPORT_REQUEST_STATUSES).optional(),
    assignedTo: text("Assigned to", 120).optional(),
    // Shown to the business with the change.
    message: text("Message", 2000).optional(),
    // What the centre provided (lab hours, interns, equipment), shown under "Resources used".
    provided: text("What was provided", 2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });
export type AdminSupportRequestInput = z.output<typeof adminSupportRequestSchema>;
export const supportCommentSchema = z.object({
  body: z.string({ error: "Write a message" }).trim().min(1, "Write a message").max(3000, "Message is too long"),
});
export const adminSupportQuerySchema = z.object({
  status: z.enum([...SUPPORT_REQUEST_STATUSES, "open"]).optional(),
});

// --- Views ---------------------------------------------------------------------------------------------------------

export type BusinessFields = Omit<
  MsmeApplicationInput,
  "supportOptions" | "supportDetails" | "howHeard" | "consent" | "company"
>;

export type MsmeApplicationView = BusinessFields & {
  id: string;
  reference: string;
  supportOptions: MsmeSupportOption[];
  supportDetails: string;
  howHeard: string;
  status: MsmeApplicationStatus;
  businessId: string | null;
  inviteSentAt: string | null;
  inviteExpiresAt: string | null;
  // False when the invitation email could not be sent: the admin shares the link another way.
  inviteEmailSent: boolean | null;
  inviteAccepted: boolean;
  events: { at: string; action: string; by: string; message: string; note: string }[];
  createdAt: string;
};

export type BusinessView = BusinessFields & {
  id: string;
  reference: string;
  status: BusinessStatus;
  ownerName: string | null;
  ownerJoined: boolean;
  // The request it was onboarded from (admin only), where the invitation can be sent again.
  applicationId?: string | null;
  openRequests: number;
  unreadMessages: number;
  onboardedAt: string;
  createdAt: string;
  // Admin only.
  adminNotes?: string;
};

export type SupportRequestView = {
  id: string;
  businessId: string;
  businessName: string;
  category: MsmeSupportOption;
  title: string;
  description: string;
  neededBy: string;
  priority: SupportRequestPriority;
  status: SupportRequestStatus;
  assignedTo: string;
  provided: string;
  history: { at: string; status: SupportRequestStatus | null; by: string; message: string }[];
  comments: { id: string; author: { name: string; role: "business" | "admin" }; body: string; createdAt: string }[];
  createdAt: string;
  updatedAt: string;
};

export type BusinessMessageView = {
  id: string;
  side: "business" | "admin";
  authorName: string;
  body: string;
  createdAt: string;
};
