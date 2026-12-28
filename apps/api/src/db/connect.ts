import dns from "node:dns";
import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

export const connectDatabase = async (uri: string, dnsServers: string[] = []) => {
  if (dnsServers.length > 0) {
    dns.setServers(dnsServers);
  }
  await mongoose.connect(uri, { family: 4, serverSelectionTimeoutMS: 15_000 });
  // Build every model's collection and indexes before serving. The booking guard relies on unique indexes, and
  // transactions cannot create collections on older servers, so this must not happen lazily.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  logger.info({ db: mongoose.connection.name }, "Connected to MongoDB");
};

export const disconnectDatabase = async () => {
  await mongoose.disconnect();
};

export const isDatabaseConnected = () => mongoose.connection.readyState === mongoose.ConnectionStates.connected;
