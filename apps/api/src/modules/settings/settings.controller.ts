import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.js";
import * as settingsService from "./settings.service.js";

export async function getBooking(_req: Request, res: Response) {
  res.json({ settings: await settingsService.getBookingSettings() });
}

export async function updateBooking(req: Request, res: Response) {
  const settings = await settingsService.updateBookingSettings(req.body, currentUser(req)._id);
  res.json({ message: "Booking settings saved", settings });
}
