import type { AdminTicketsQuery } from "@makershub/shared";
import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as ticketService from "./ticket.service.js";

type IdParams = { id: string };

export async function create(req: Request, res: Response) {
  const ticket = await ticketService.createTicket(currentUser(req), req.body);
  res.status(201).json({ message: "Ticket raised", ticket });
}

export async function listMine(req: Request, res: Response) {
  res.json({ tickets: await ticketService.listTicketsForUser(currentUser(req)) });
}

export async function listAll(req: Request, res: Response) {
  res.json(await ticketService.listTicketsForAdmin(req.query as unknown as AdminTicketsQuery));
}

export async function get(req: Request<IdParams>, res: Response) {
  res.json({ ticket: await ticketService.getTicket(currentUser(req), req.params.id) });
}

export async function impact(req: Request<IdParams>, res: Response) {
  res.json({ impact: await ticketService.getTicketImpact(req.params.id) });
}

export async function comment(req: Request<IdParams>, res: Response) {
  const ticket = await ticketService.addComment(currentUser(req), req.params.id, req.body.body);
  res.status(201).json({ message: "Reply posted", ticket });
}

export async function reopen(req: Request<IdParams>, res: Response) {
  const ticket = await ticketService.reopenTicket(currentUser(req), req.params.id, req.body);
  res.json({ message: "Ticket reopened", ticket });
}

export async function update(req: Request<IdParams>, res: Response) {
  const ticket = await ticketService.updateTicketAsAdmin(currentUser(req), req.params.id, req.body);
  res.json({ message: "Ticket updated", ticket });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await ticketService.deleteTicket(req.params.id);
  res.json({ message: "Ticket deleted" });
}
