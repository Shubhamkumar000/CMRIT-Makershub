import {
  ADMIN_RESOURCES_PAGE_SIZE,
  isOneOf,
  RESOURCE_CATEGORIES,
  RESOURCE_TYPES,
  type AdminResourcesQuery,
  type ResourceInput,
} from "@makershub/shared";
import type { QueryFilter } from "mongoose";
import { notFound, validationFailed } from "../../lib/errors.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { containsInsensitive } from "../../lib/regex.js";
import { ResourceModel, type Resource } from "./resource.model.js";

export type PublicResourceFilters = { search?: string; category?: string; type?: string; featured?: string };

const isActiveFilter = (value?: string) => Boolean(value) && value !== "all" && value !== "All";

// Published resources for everyone. Search and category narrow the list together.
export async function listPublishedResources(filters: PublicResourceFilters) {
  const conditions: QueryFilter<Resource>[] = [{ status: "Published" }];
  if (filters.search) {
    const regex = containsInsensitive(filters.search);
    conditions.push({
      $or: [{ title: regex }, { shortDescription: regex }, { description: regex }, { tags: { $in: [regex] } }],
    });
  }
  if (filters.category && isActiveFilter(filters.category)) {
    if (!isOneOf(RESOURCE_CATEGORIES, filters.category)) return [];
    conditions.push({ category: filters.category });
  }
  if (filters.type && isActiveFilter(filters.type)) {
    // An unknown type matches nothing, so it is answered without a query.
    if (!isOneOf(RESOURCE_TYPES, filters.type)) return [];
    conditions.push({ type: filters.type });
  }
  if (filters.featured === "true") conditions.push({ featured: true });
  return ResourceModel.find({ $and: conditions }).sort({ featured: -1, createdAt: -1 });
}

export async function listResourcesForAdmin(query: AdminResourcesQuery) {
  const conditions: QueryFilter<Resource>[] = [];
  if (query.status) conditions.push({ status: query.status });
  if (query.category) conditions.push({ category: query.category });
  if (query.q) {
    const regex = containsInsensitive(query.q);
    conditions.push({ $or: [{ title: regex }, { shortDescription: regex }, { tags: { $in: [regex] } }] });
  }
  const filter = conditions.length ? { $and: conditions } : {};
  const [resources, total, counts] = await Promise.all([
    ResourceModel.find(filter)
      .sort({ updatedAt: -1 })
      .skip((query.page - 1) * ADMIN_RESOURCES_PAGE_SIZE)
      .limit(ADMIN_RESOURCES_PAGE_SIZE),
    ResourceModel.countDocuments(filter),
    ResourceModel.aggregate<{ _id: string; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    resources,
    total,
    page: query.page,
    pageSize: ADMIN_RESOURCES_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])),
  };
}

// Drafts are visible only to admins.
export async function getResource(id: string, includeDrafts: boolean) {
  const resource = await ResourceModel.findOne(includeDrafts ? { _id: id } : { _id: id, status: "Published" });
  if (!resource) throw notFound("Resource not found.");
  return resource;
}

// Files and cover images must be uploaded from the admin page (our own storage).
function assertOwnFiles(input: ResourceInput) {
  if ([input.fileUrl, input.thumbnail].some((url) => url && !isOwnStoredFileUrl(url))) {
    throw validationFailed([{ path: "fileUrl", msg: "Upload files and cover images from this page" }]);
  }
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

export function createResource(input: ResourceInput) {
  assertOwnFiles(input);
  return ResourceModel.create(toResourceFields(input));
}

export async function updateResource(id: string, input: ResourceInput) {
  assertOwnFiles(input);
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
