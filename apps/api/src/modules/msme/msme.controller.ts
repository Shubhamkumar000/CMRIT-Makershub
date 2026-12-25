import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as msmeService from "./msme.service.js";

type IdParams = { id: string };
type RequestIdParams = { requestId: string };

export async function onboard(req: Request, res: Response) {
  const msme = await msmeService.onboard(currentUser(req), req.body);
  res.status(201).json({ message: "MSME connected successfully", msme });
}

export async function listAll(_req: Request, res: Response) {
  res.json({ msmes: await msmeService.listAllMsmes() });
}

export async function myProfile(req: Request, res: Response) {
  res.json({ msme: await msmeService.getOwnProfile(currentUser(req)) });
}

export async function getOne(req: Request<IdParams>, res: Response) {
  res.json({ msme: await msmeService.getMsme(req.params.id, currentUser(req)) });
}

export async function update(req: Request<IdParams>, res: Response) {
  const msme = await msmeService.updateMsme(req.params.id, currentUser(req), req.body);
  res.json({ message: "MSME updated successfully", msme });
}

export async function createSupportRequest(req: Request<IdParams>, res: Response) {
  const request = await msmeService.createSupportRequest(req.params.id, currentUser(req), req.body);
  res.status(201).json({ message: "Support request created successfully", request });
}

export async function listSupportRequests(req: Request<IdParams>, res: Response) {
  res.json({ requests: await msmeService.listSupportRequests(req.params.id, currentUser(req)) });
}

export async function getSupportRequest(req: Request<RequestIdParams>, res: Response) {
  res.json({ request: await msmeService.getSupportRequest(req.params.requestId, currentUser(req)) });
}

export async function updateSupportRequest(req: Request<RequestIdParams>, res: Response) {
  const request = await msmeService.updateSupportRequest(req.params.requestId, req.body);
  res.json({ message: "Support request updated successfully", request });
}
