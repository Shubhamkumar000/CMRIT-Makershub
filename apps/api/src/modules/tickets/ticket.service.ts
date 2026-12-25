import type { CreateTicketInput, UpdateTicketStatusInput } from "@makershub/shared";
import { notFound } from "../../lib/errors.js";
import * as notifications from "../notifications/notification.service.js";
import type { UserDocument } from "../users/user.model.js";
import { TicketModel } from "./ticket.model.js";

export async function createTicket(user: UserDocument, input: CreateTicketInput) {
  const ticket = await TicketModel.create({
    userId: user._id,
    userName: user.name,
    userEmail: user.email,
    equipment: input.equipment,
    title: input.title,
    description: input.description,
    priority: input.priority || "medium",
  });

  await notifications.notifyAdmins({
    message: `New ticket: "${input.title}" from ${user.name}`,
    ticketId: ticket._id,
    type: "ticket_created",
  });

  return ticket;
}

export const listTicketsForUser = (userId: UserDocument["_id"]) => TicketModel.find({ userId }).sort({ createdAt: -1 });

export const listAllTickets = () => TicketModel.find().populate("userId", "name email phone").sort({ createdAt: -1 });

export async function updateTicketStatus(id: string, input: UpdateTicketStatusInput) {
  const ticket = await TicketModel.findByIdAndUpdate(
    id,
    { status: input.status, assignedTo: input.assignedTo || "" },
    { returnDocument: "after" },
  ).populate<{ userId: UserDocument }>("userId", "name email");
  if (!ticket) throw notFound("Ticket not found");

  if (input.status === "resolved" || input.status === "in-progress") {
    const resolved = input.status === "resolved";
    // KNOWN BUG (Phase 3.2): "ticket_in_progress" is not an allowed notification type, so moving a
    // ticket to in-progress saves the ticket and then fails here with a validation error.
    await notifications.notifyUser(ticket.userId._id, {
      message: resolved
        ? `Your ticket "${ticket.title}" has been resolved!`
        : `Your ticket "${ticket.title}" is now in progress.`,
      ticketId: ticket._id,
      type: resolved ? "ticket_resolved" : "ticket_in_progress",
    });
  }

  return ticket;
}

export async function deleteTicket(id: string) {
  const ticket = await TicketModel.findByIdAndDelete(id);
  if (!ticket) throw notFound("Ticket not found");
  await notifications.deleteForTicket(id);
}
