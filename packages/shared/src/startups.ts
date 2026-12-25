import { z } from "zod";

export const APPLICANT_TYPES = ["student", "faculty", "external"] as const;
export type ApplicantType = (typeof APPLICANT_TYPES)[number];

export const VENTURE_STAGES = ["startup", "idea"] as const;
export type VentureStage = (typeof VENTURE_STAGES)[number];

export const APPLICATION_STATUSES = [
  "Submitted",
  "Under Review",
  "Shortlisted",
  "Interview / Discussion",
  "Approved",
  "Incubated",
  "Rejected",
  "On Hold",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const PUBLISHED_CATEGORIES = ["Student", "Faculty"] as const;
export type PublishedCategory = (typeof PUBLISHED_CATEGORIES)[number];

// The application form's answers. Its shape is validated in Phase 3.4; for now any object is accepted.
export const applicationFormDataSchema = z.record(z.string(), z.unknown(), {
  error: "Application form data is required",
});

export const submitApplicationSchema = z.object({
  applicantType: z.enum(APPLICANT_TYPES, { error: "Invalid applicant type" }),
  ventureStage: z.enum(VENTURE_STAGES, { error: "Invalid venture stage" }),
  formData: applicationFormDataSchema,
});
export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;

export const updateApplicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES, { error: "Invalid status" }),
  note: z.string().trim().optional(),
});
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;

export const updateApplicationNotesSchema = z.object({
  adminNotes: z.string().optional(),
  assignedTo: z.string().optional(),
});
export type UpdateApplicationNotesInput = z.infer<typeof updateApplicationNotesSchema>;

export const publicProfileSchema = z.object({
  logo: z.string().optional(),
  startupName: z.string().optional(),
  founder: z.string().optional(),
  sector: z.string().optional(),
  shortDescription: z.string().optional(),
  problem: z.string().optional(),
  solution: z.string().optional(),
  website: z.string().optional(),
  socialLinks: z.array(z.string()).optional(),
  currentStage: z.string().optional(),
  incubationInfo: z.string().optional(),
});
export type PublicProfileInput = z.infer<typeof publicProfileSchema>;

export const updateApplicationPublishSchema = z.object({
  published: z.boolean().optional(),
  publishedCategory: z.enum(PUBLISHED_CATEGORIES, { error: "Invalid published category" }).optional(),
  publicProfile: publicProfileSchema.optional(),
});
export type UpdateApplicationPublishInput = z.infer<typeof updateApplicationPublishSchema>;
