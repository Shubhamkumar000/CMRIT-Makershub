import { createBookingSchema, updateBookingStatusSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin, requireStudentOrMsme } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as bookings from "./booking.controller.js";

export const bookingRouter = Router();

bookingRouter.post("/", authenticate, requireStudentOrMsme, validateBody(createBookingSchema), bookings.create);
bookingRouter.get("/my-bookings", authenticate, requireStudentOrMsme, bookings.listMine);
bookingRouter.get("/", authenticate, requireAdmin, bookings.listAll);
bookingRouter.patch(
  "/:id/status",
  authenticate,
  requireAdmin,
  validateBody(updateBookingStatusSchema),
  bookings.updateStatus,
);
