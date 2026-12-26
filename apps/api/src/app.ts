import cookieParser from "cookie-parser";
import cors, { type CorsOptions } from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { config } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requireAllowedOrigin } from "./middleware/origin-check.js";
import { createRateLimiters } from "./middleware/rate-limit.js";
import { apiRouter } from "./routes.js";

const JSON_BODY_LIMIT = "10mb";

const corsOptions: CorsOptions = {
  // Outside production every origin is allowed. In production, requests without an Origin header
  // (curl, health checks, server-to-server) are allowed; browsers always send one, and unknown
  // origins simply get no CORS headers, so the browser blocks them.
  origin: (origin, callback) => {
    callback(null, !config.isProduction || !origin || config.corsOrigins.includes(origin));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// Builds the Express application. No side effects: the database connection and port are handled by server.ts.
export function createApp() {
  const app = express();

  // Render (and most hosts) sit behind one proxy; needed for correct client IPs in rate limiting.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/api/health" } }));
  app.use(cors(corsOptions));
  app.use(helmet());

  const limiters = createRateLimiters(config);
  app.use("/api/auth", limiters.auth);
  app.post("/api/msme/applications", limiters.publicForm);
  app.use("/api", limiters.api);

  app.use(cookieParser());
  app.use(requireAllowedOrigin);
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use("/api", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
