import type { Request, Response } from "express";
import * as eventService from "./event.service.js";

type IdParams = { id: string };

export async function list(_req: Request, res: Response) {
  res.json({ events: await eventService.listEvents() });
}

export async function create(req: Request, res: Response) {
  const event = await eventService.createEvent(req.body);
  res.status(201).json({ message: "Event created successfully", event });
}

export async function update(req: Request<IdParams>, res: Response) {
  const event = await eventService.updateEvent(req.params.id, req.body);
  res.json({ message: "Event updated successfully", event });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await eventService.deleteEvent(req.params.id);
  res.json({ message: "Event deleted successfully" });
}
