import {
  adminBookingsQuerySchema,
  availabilityQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
  quoteBookingSchema,
  updatePaymentSchema,
} from "@makershub/shared";
import { Router } from "express";
import { authenticate, optionalAuthenticate, requireAdmin, requireMember } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import * as bookings from "./booking.controller.js";

export const bookingRouter = Router();

// Public, so people can see free slots before logging in.
bookingRouter.get("/availability", optionalAuthenticate, validateQuery(availabilityQuerySchema), bookings.availability);
bookingRouter.post("/quote", authenticate, requireMember, validateBody(quoteBookingSchema), bookings.quote);
bookingRouter.post("/", authenticate, requireMember, validateBody(createBookingSchema), bookings.create);
bookingRouter.get("/mine", authenticate, requireMember, bookings.listMine);
bookingRouter.get("/", authenticate, requireAdmin, validateQuery(adminBookingsQuerySchema), bookings.listAll);
// Owner or admin.
bookingRouter.get("/:id", authenticate, bookings.get);
bookingRouter.post("/:id/cancel", authenticate, validateBody(cancelBookingSchema), bookings.cancel);
bookingRouter.patch(
  "/:id/payment",
  authenticate,
  requireAdmin,
  validateBody(updatePaymentSchema),
  bookings.updatePayment,
);
