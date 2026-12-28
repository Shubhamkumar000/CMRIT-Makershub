import { z } from "zod";
import { requiredTrimmedString, pageNumber } from "./validation.js";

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

// A resource is an article the incubation centre publishes for everyone: a guide, a scheme explained, a template to
// download, a video or a useful link. The body supports simple formatting: "## Heading", "- bullet" and links.
export const resourceSchema = z.object({
  title: requiredTrimmedString("Title is required").pipe(text("Title", 160)),
  shortDescription: requiredTrimmedString("Write a short summary").pipe(text("Summary", 300)),
  category: z.enum(RESOURCE_CATEGORIES, { error: "Choose a category" }),
  type: z.enum(RESOURCE_TYPES, { error: "Choose a type" }),
  description: text("Article", 30_000).default(""),
  tags: z
    .array(text("Tag", 40).min(1))
    .max(12, "Add at most 12 tags")
    .default([])
    .transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]),
  fileUrl: link("File"),
  externalUrl: link("Link"),
  videoUrl: link("Video link"),
  thumbnail: link("Cover image"),
  author: text("Author", 100).default(""),
  organization: text("Organisation", 120).default(""),
  status: z.enum(RESOURCE_STATUSES, { error: "Invalid status" }).default("Draft"),
  featured: z.boolean().default(false),
});
export type ResourceInput = z.output<typeof resourceSchema>;

export const ADMIN_RESOURCES_PAGE_SIZE = 50;
export const adminResourcesQuerySchema = z.object({
  status: z.enum(RESOURCE_STATUSES).optional(),
  category: z.enum(RESOURCE_CATEGORIES).optional(),
  q: z.string().trim().max(100).optional(),
  page: pageNumber,
});
export type AdminResourcesQuery = z.output<typeof adminResourcesQuerySchema>;

export type ResourceView = ResourceInput & {
  id: string;
  views: number;
  downloads: number;
  createdAt: string;
  updatedAt: string;
};
