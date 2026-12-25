import dns from "node:dns";
import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

export const connectDatabase = async (uri: string, dnsServers: string[] = []) => {
  if (dnsServers.length > 0) {
    dns.setServers(dnsServers);
  }
  await mongoose.connect(uri, { family: 4, serverSelectionTimeoutMS: 15_000 });
  logger.info({ db: mongoose.connection.name }, "Connected to MongoDB");
};

export const disconnectDatabase = async () => {
  await mongoose.disconnect();
};

export const isDatabaseConnected = () => mongoose.connection.readyState === mongoose.ConnectionStates.connected;
