import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as bookingService from "./booking.service.js";

export async function create(req: Request, res: Response) {
  const booking = await bookingService.createBooking(currentUser(req)._id, req.body);
  res.status(201).json({
    message: "Booking created successfully",
    booking: {
      id: booking._id,
      invoiceNumber: booking.invoiceNumber,
      serviceName: booking.serviceName,
      fee: booking.fee,
      date: booking.date,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      createdAt: booking.createdAt,
    },
  });
}

export async function listMine(req: Request, res: Response) {
  res.json({ bookings: await bookingService.listBookingsForUser(currentUser(req)._id) });
}

export async function listAll(_req: Request, res: Response) {
  res.json({ bookings: await bookingService.listAllBookings() });
}

export async function updateStatus(req: Request<{ id: string }>, res: Response) {
  const booking = await bookingService.updateBookingStatus(req.params.id, req.body);
  res.json({ message: "Booking updated successfully", booking });
}
