import type { AdminBookingsQuery } from "@makershub/shared";
import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as bookingService from "./booking.service.js";

type IdParams = { id: string };

export async function availability(req: Request, res: Response) {
  const { itemId, date } = req.query as { itemId: string; date: string };
  res.json({ availability: await bookingService.getDayAvailability(itemId, date, req.user ?? null) });
}

export async function quote(req: Request, res: Response) {
  res.json({ quote: await bookingService.quoteBooking(currentUser(req), req.body) });
}

export async function create(req: Request, res: Response) {
  const booking = await bookingService.createBooking(currentUser(req), req.body);
  res.status(201).json({ message: "Booking confirmed", booking });
}

export async function listMine(req: Request, res: Response) {
  res.json({ bookings: await bookingService.listBookingsForUser(currentUser(req)) });
}

export async function get(req: Request<IdParams>, res: Response) {
  res.json({ booking: await bookingService.getBooking(currentUser(req), req.params.id) });
}

export async function cancel(req: Request<IdParams>, res: Response) {
  const booking = await bookingService.cancelBooking(currentUser(req), req.params.id, req.body);
  res.json({ message: "Booking cancelled", booking });
}

export async function listAll(req: Request, res: Response) {
  res.json(await bookingService.listBookingsForAdmin(req.query as unknown as AdminBookingsQuery));
}

export async function updatePayment(req: Request<IdParams>, res: Response) {
  const booking = await bookingService.updatePayment(req.params.id, req.body);
  res.json({ message: "Payment status updated", booking });
}
