import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as startupService from "./startup.service.js";

type IdParams = { id: string };

const queryString = (value: unknown) => (typeof value === "string" ? value : undefined);

export async function submit(req: Request, res: Response) {
  const { applicationId, status } = await startupService.submitApplication(req.user, req.body);
  res.status(201).json({ message: "Application submitted successfully", applicationId, status });
}

export async function myApplication(req: Request, res: Response) {
  const application = await startupService.getLatestApplicationForUser(currentUser(req));
  res.json({ application: application ?? null });
}

export async function listPublicStudent(_req: Request, res: Response) {
  res.json({ startups: await startupService.listPublished("Student") });
}

export async function listPublicFaculty(_req: Request, res: Response) {
  res.json({ startups: await startupService.listPublished("Faculty") });
}

export async function getPublic(req: Request<IdParams>, res: Response) {
  res.json({ startup: await startupService.getPublished(req.params.id) });
}

export async function adminList(req: Request, res: Response) {
  const applications = await startupService.listApplications({
    search: queryString(req.query.search),
    applicantType: queryString(req.query.applicantType),
    ventureStage: queryString(req.query.ventureStage),
    status: queryString(req.query.status),
  });
  res.json({ applications });
}

export async function adminGet(req: Request<IdParams>, res: Response) {
  res.json({ application: await startupService.getApplication(req.params.id) });
}

export async function adminUpdateStatus(req: Request<IdParams>, res: Response) {
  const application = await startupService.updateStatus(req.params.id, currentUser(req), req.body);
  res.json({ message: "Application status updated successfully", application });
}

export async function adminUpdateNotes(req: Request<IdParams>, res: Response) {
  const application = await startupService.updateNotes(req.params.id, req.body);
  res.json({ message: "Internal details updated successfully", application });
}

export async function adminUpdatePublishing(req: Request<IdParams>, res: Response) {
  const application = await startupService.updatePublishing(req.params.id, req.body);
  res.json({ message: "Publishing preferences updated successfully", application });
}
