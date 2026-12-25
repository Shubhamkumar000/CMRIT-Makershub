import { z } from "zod";
import { email, requiredString, requiredTrimmedString } from "./validation.js";

export const BUSINESS_TYPES = ["Proprietorship", "Partnership", "LLP", "Private Limited", "Other"] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const BUSINESS_STAGES = ["Idea", "Prototype", "Early Revenue", "Growing", "Established"] as const;
export type BusinessStage = (typeof BUSINESS_STAGES)[number];

export const MSME_STATUSES = ["Under Review", "Active", "On Hold", "Completed"] as const;
export type MsmeStatus = (typeof MSME_STATUSES)[number];

export const SUPPORT_REQUEST_STATUSES = ["Requested", "Under Review", "Assigned", "In Progress", "Completed"] as const;
export type SupportRequestStatus = (typeof SUPPORT_REQUEST_STATUSES)[number];

export const SUPPORT_REQUEST_PRIORITIES = ["low", "medium", "high"] as const;
export type SupportRequestPriority = (typeof SUPPORT_REQUEST_PRIORITIES)[number];

export const onboardMsmeSchema = z.object({
  businessName: requiredTrimmedString("Business / Startup name is required"),
  founderName: requiredTrimmedString("Founder name is required"),
  email: email("Valid email is required"),
  phone: requiredTrimmedString("Phone number is required"),
  udyamNumber: requiredTrimmedString("Udyam registration number is required"),
  registrationDate: requiredString("Date of MSME registration is required"),
  businessType: z.enum(BUSINESS_TYPES, { error: "Invalid business type" }),
  sector: requiredTrimmedString("Industry / Sector is required"),
  productService: requiredTrimmedString("Product / Service name is required"),
  description: requiredTrimmedString("Business description is required"),
  businessStage: z.enum(BUSINESS_STAGES, { error: "Invalid business stage" }),
  supportRequired: z.array(z.string(), { error: "Invalid value" }).optional(),
  supportDescription: z.string().optional(),
  documents: z.string().optional(),
});
export type OnboardMsmeInput = z.infer<typeof onboardMsmeSchema>;

// Fields an MSME owner may change on their own profile. Admins may additionally change `status`.
export const updateMsmeSchema = z.object({
  businessName: z.string().optional(),
  founderName: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  udyamNumber: z.string().optional(),
  registrationDate: z.string().optional(),
  businessType: z.string().optional(),
  sector: z.string().optional(),
  productService: z.string().optional(),
  description: z.string().optional(),
  businessStage: z.string().optional(),
  supportRequired: z.array(z.string()).optional(),
  supportDescription: z.string().optional(),
  documents: z.string().optional(),
  status: z.string().optional(),
});
export type UpdateMsmeInput = z.infer<typeof updateMsmeSchema>;

export const createSupportRequestSchema = z.object({
  category: requiredString("Support category is required"),
  description: requiredString("Description is required"),
  expectedTimeline: requiredString("Expected timeline is required"),
  priority: z.enum(SUPPORT_REQUEST_PRIORITIES, { error: "Invalid priority" }),
  documents: z.string().optional(),
});
export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;

export const updateSupportRequestSchema = z.object({
  status: z.enum(SUPPORT_REQUEST_STATUSES, { error: "Invalid status" }).optional(),
  assignedTo: z.string().optional(),
  adminNotes: z.string().optional(),
  timelineNote: z.string().optional(),
});
export type UpdateSupportRequestInput = z.infer<typeof updateSupportRequestSchema>;
