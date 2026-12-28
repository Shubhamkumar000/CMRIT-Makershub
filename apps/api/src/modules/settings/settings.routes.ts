import { bookingSettingsSchema } from "@makershub/shared";
import { Router } from "express";
import { authenticate, requireAdmin } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import * as settings from "./settings.controller.js";

export const settingsRouter = Router();

// Public: the booking pages show the CMRIT discount and closed days.
settingsRouter.get("/booking", settings.getBooking);
settingsRouter.put("/booking", authenticate, requireAdmin, validateBody(bookingSettingsSchema), settings.updateBooking);
