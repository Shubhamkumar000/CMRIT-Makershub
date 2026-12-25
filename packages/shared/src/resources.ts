import { z } from "zod";
import { requiredTrimmedString } from "./validation.js";

export const RESOURCE_CATEGORIES = [
  "Government Schemes & Grants",
  "Guides & Documents",
  "Makerspace Resources",
  "Templates",
  "Learning Resources",
  "Important Links",
] as const;
export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const RESOURCE_TYPES = ["PDF", "Document", "Video", "External Link", "Guide", "Template"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const RESOURCE_STATUSES = ["Draft", "Published"] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export const resourceSchema = z.object({
  title: requiredTrimmedString("Title is required"),
  shortDescription: requiredTrimmedString("Short description is required"),
  category: z.enum(RESOURCE_CATEGORIES, { error: "Invalid category" }),
  type: z.enum(RESOURCE_TYPES, { error: "Invalid resource type" }),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  fileUrl: z.string().optional(),
  externalUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  thumbnail: z.string().optional(),
  author: z.string().optional(),
  organization: z.string().optional(),
  status: z.enum(RESOURCE_STATUSES, { error: "Invalid status" }).optional(),
  featured: z.boolean().optional(),
});
export type ResourceInput = z.infer<typeof resourceSchema>;
