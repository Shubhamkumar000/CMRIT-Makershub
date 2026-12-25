import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingRouter } from "./modules/bookings/booking.routes.js";
import { eventRouter } from "./modules/events/event.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { inventoryRouter } from "./modules/inventory/inventory.routes.js";
import { msmeRouter } from "./modules/msme/msme.routes.js";
import { notificationRouter } from "./modules/notifications/notification.routes.js";
import { resourceRouter } from "./modules/resources/resource.routes.js";
import { startupRouter } from "./modules/startups/startup.routes.js";
import { ticketRouter } from "./modules/tickets/ticket.routes.js";
import { uploadRouter } from "./modules/uploads/upload.routes.js";

// Every API route, mounted under /api by app.ts.
export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/bookings", bookingRouter);
apiRouter.use("/events", eventRouter);
apiRouter.use("/inventory", inventoryRouter);
apiRouter.use("/tickets", ticketRouter);
apiRouter.use("/notifications", notificationRouter);
apiRouter.use("/uploads", uploadRouter);
apiRouter.use("/msme", msmeRouter);
apiRouter.use("/resources", resourceRouter);
apiRouter.use("/startups", startupRouter);
