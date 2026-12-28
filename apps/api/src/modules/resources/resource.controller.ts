import type { AdminResourcesQuery } from "@makershub/shared";
import type { Request, Response } from "express";
import * as resourceService from "./resource.service.js";

type IdParams = { id: string };

const queryString = (value: unknown) => (typeof value === "string" ? value : undefined);

export async function listPublished(req: Request, res: Response) {
  const resources = await resourceService.listPublishedResources({
    search: queryString(req.query.search),
    category: queryString(req.query.category),
    type: queryString(req.query.type),
    featured: queryString(req.query.featured),
  });
  res.json({ resources });
}

export async function listAll(req: Request, res: Response) {
  res.json(await resourceService.listResourcesForAdmin(req.query as unknown as AdminResourcesQuery));
}

export async function getOne(req: Request<IdParams>, res: Response) {
  const resource = await resourceService.getResource(req.params.id, req.user?.accountType === "admin");
  res.json({ resource });
}

export async function create(req: Request, res: Response) {
  const resource = await resourceService.createResource(req.body);
  res.status(201).json({ message: "Resource created successfully", resource });
}

export async function update(req: Request<IdParams>, res: Response) {
  const resource = await resourceService.updateResource(req.params.id, req.body);
  res.json({ message: "Resource updated successfully", resource });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await resourceService.deleteResource(req.params.id);
  res.json({ message: "Resource deleted successfully" });
}

export async function toggleStatus(req: Request<IdParams>, res: Response) {
  const resource = await resourceService.togglePublished(req.params.id);
  res.json({ message: `Resource status updated to ${resource.status}`, resource });
}

export async function toggleFeatured(req: Request<IdParams>, res: Response) {
  const resource = await resourceService.toggleFeatured(req.params.id);
  res.json({ message: `Resource featured state updated to ${resource.featured}`, resource });
}

export async function trackView(req: Request<IdParams>, res: Response) {
  res.json({ views: await resourceService.incrementCounter(req.params.id, "views") });
}

export async function trackDownload(req: Request<IdParams>, res: Response) {
  res.json({ downloads: await resourceService.incrementCounter(req.params.id, "downloads") });
}
