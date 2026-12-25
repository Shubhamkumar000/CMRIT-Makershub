import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

// One in-memory MongoDB for the whole run; every test file uses its own database on it.
// A single-member replica set, because bookings use transactions (as on Atlas, which is always a replica set).
export default async function setup(project: TestProject) {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  project.provide("mongoUri", mongo.getUri());
  return async () => {
    await mongo.stop();
  };
}
