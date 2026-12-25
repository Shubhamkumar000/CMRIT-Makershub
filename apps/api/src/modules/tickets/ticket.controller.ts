import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as ticketService from "./ticket.service.js";

type IdParams = { id: string };

export async function create(req: Request, res: Response) {
  const ticket = await ticketService.createTicket(currentUser(req), req.body);
  res.status(201).json({ message: "Ticket created successfully", ticket });
}

export async function listMine(req: Request, res: Response) {
  res.json({ tickets: await ticketService.listTicketsForUser(currentUser(req)._id) });
}

export async function listAll(_req: Request, res: Response) {
  res.json({ tickets: await ticketService.listAllTickets() });
}

export async function updateStatus(req: Request<IdParams>, res: Response) {
  const ticket = await ticketService.updateTicketStatus(req.params.id, req.body);
  res.json({ message: "Ticket updated successfully", ticket });
}

export async function remove(req: Request<IdParams>, res: Response) {
  await ticketService.deleteTicket(req.params.id);
  res.json({ message: "Ticket deleted successfully" });
}
