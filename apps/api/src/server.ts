import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./db/connect.js";
import { logger } from "./lib/logger.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main() {
  await connectDatabase(config.mongodbUri, config.dnsServers);

  const server = createApp().listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, "API listening");
  });

  // Render and most hosts send SIGTERM before replacing an instance: finish in-flight requests, then exit.
  const shutdown = (signal: string) => {
    logger.info({ signal }, "Shutting down");
    const forceExit = setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    server.close(async () => {
      await disconnectDatabase();
      clearTimeout(forceExit);
      process.exit(0);
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
  logger.fatal({ err: error }, "Failed to start the API");
  process.exit(1);
});
