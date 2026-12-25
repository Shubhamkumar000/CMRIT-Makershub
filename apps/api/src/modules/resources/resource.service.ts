import { isOneOf, RESOURCE_TYPES, type ResourceInput } from "@makershub/shared";
import type { QueryFilter } from "mongoose";
import { notFound } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import { ResourceModel, type Resource } from "./resource.model.js";

export type PublicResourceFilters = { search?: string; category?: string; type?: string; featured?: string };

const isActiveFilter = (value?: string) => Boolean(value) && value !== "all" && value !== "All";

export async function listPublishedResources(filters: PublicResourceFilters) {
  const query: QueryFilter<Resource> = { status: "Published" };
  const or: QueryFilter<Resource>[] = [];

  if (filters.search) {
    const regex = containsInsensitive(filters.search);
    or.push({ title: regex }, { shortDescription: regex }, { description: regex }, { tags: { $in: [regex] } });
  }
  // The category filter matches the category name or a tag.
  // KNOWN ISSUE (Phase 3.6): it is OR-ed with the search terms instead of AND-ed.
  if (filters.category && isActiveFilter(filters.category)) {
    const regex = containsInsensitive(filters.category);
    or.push({ category: regex }, { tags: { $in: [regex] } });
  }
  if (or.length > 0) query.$or = or;
  if (filters.type && isActiveFilter(filters.type)) {
    // An unknown type matches nothing, so it is answered without a query.
    if (!isOneOf(RESOURCE_TYPES, filters.type)) return [];
    query.type = filters.type;
  }
  if (filters.featured === "true") query.featured = true;

  return ResourceModel.find(query).sort({ createdAt: -1 });
}

export const listAllResources = () => ResourceModel.find().sort({ createdAt: -1 });

// Drafts are visible only to admins.
export async function getResource(id: string, includeDrafts: boolean) {
  const resource = await ResourceModel.findOne(includeDrafts ? { _id: id } : { _id: id, status: "Published" });
  if (!resource) throw notFound("Resource not found.");
  return resource;
}

// Every optional field is reset to its default when omitted, on create and on update.
const toResourceFields = (input: ResourceInput) => ({
  title: input.title,
  shortDescription: input.shortDescription,
  description: input.description || "",
  category: input.category,
  type: input.type,
  tags: input.tags || [],
  fileUrl: input.fileUrl || "",
  externalUrl: input.externalUrl || "",
  videoUrl: input.videoUrl || "",
  thumbnail: input.thumbnail || "",
  author: input.author || "",
  organization: input.organization || "",
  status: input.status || "Draft",
  featured: input.featured || false,
});

export const createResource = (input: ResourceInput) => ResourceModel.create(toResourceFields(input));

export async function updateResource(id: string, input: ResourceInput) {
  const resource = await ResourceModel.findByIdAndUpdate(id, toResourceFields(input), { returnDocument: "after" });
  if (!resource) throw notFound("Resource not found.");
  return resource;
}

export async function deleteResource(id: string) {
  const resource = await ResourceModel.findByIdAndDelete(id);
  if (!resource) throw notFound("Resource not found.");
}

export async function togglePublished(id: string) {
  const resource = await ResourceModel.findById(id);
  if (!resource) throw notFound("Resource not found.");
  resource.status = resource.status === "Published" ? "Draft" : "Published";
  return resource.save();
}

export async function toggleFeatured(id: string) {
  const resource = await ResourceModel.findById(id);
  if (!resource) throw notFound("Resource not found.");
  resource.featured = !resource.featured;
  return resource.save();
}

// View/download counters apply to published resources only.
export async function incrementCounter(id: string, counter: "views" | "downloads") {
  const resource = await ResourceModel.findOneAndUpdate(
    { _id: id, status: "Published" },
    { $inc: { [counter]: 1 } },
    { returnDocument: "after" },
  );
  if (!resource) throw notFound("Resource not found.");
  return resource[counter];
}
