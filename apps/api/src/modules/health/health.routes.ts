import { Router } from "express";
import { isDatabaseConnected } from "../../db/connect.js";

export const healthRouter = Router();

// Render routes traffic only to an instance whose health check passes, so it also reports the database.
healthRouter.get("/", (_req, res) => {
  const database = isDatabaseConnected() ? "connected" : "disconnected";
  res.status(database === "connected" ? 200 : 503).json({
    status: database === "connected" ? "OK" : "DEGRADED",
    database,
    timestamp: new Date().toISOString(),
  });
});
