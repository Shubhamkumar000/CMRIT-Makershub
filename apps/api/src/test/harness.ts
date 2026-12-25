import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Express } from "express";
import { MongoClient, type Db } from "mongodb";
import request from "supertest";
import { inject } from "vitest";

// API_TARGET=legacy runs the suite against the previous JavaScript backend (characterisation baseline).
// Removed together with the legacy backend once the TypeScript API has replaced it.
export const IS_LEGACY = process.env.API_TARGET === "legacy";

export const TEST_ADMIN = {
  username: "admin",
  email: "admin@cmrit.ac.in",
  password: "Correct-Horse-Battery-42",
} as const;

export const TEST_ENV: Record<string, string> = {
  NODE_ENV: "test",
  JWT_SECRET: "test-jwt-secret-that-is-definitely-longer-than-32-chars",
  ADMIN_USERNAME: TEST_ADMIN.username,
  ADMIN_EMAIL: TEST_ADMIN.email,
  ADMIN_PASSWORD: TEST_ADMIN.password,
  CORS_ORIGINS: "",
  // Never reach real third-party services from tests (dotenv does not override values that are set).
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: "",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1",
  SMTP_USER: "",
  SMTP_PASS: "",
  EMAIL_USER: "",
  EMAIL_PASS: "",
};

export type TestContext = {
  api: ReturnType<typeof request>;
  db: Db;
  close: () => Promise<void>;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_DIR = path.resolve(here, "../../../../backend");

const waitFor = async (condition: () => boolean, timeoutMs = 15_000) => {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};

// Starts the API against a fresh database. Environment overrides apply before the app's config loads.
export async function setupTestApp(envOverrides: Record<string, string> = {}): Promise<TestContext> {
  const baseUri = inject("mongoUri");
  const dbName = `test_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const mongodbUri = `${baseUri}${dbName}`;
  Object.assign(process.env, TEST_ENV, { MONGODB_URI: mongodbUri }, envOverrides);

  let app: Express;
  let closeApp: () => Promise<void>;

  if (IS_LEGACY) {
    process.env.PORT = String(20_000 + Math.floor(Math.random() * 20_000));
    app = (await import(path.join(LEGACY_DIR, "server.js"))).default;
    const legacyMongoose = (await import(path.join(LEGACY_DIR, "node_modules/mongoose/index.js"))).default;
    await waitFor(() => legacyMongoose.connection.readyState === 1);
    closeApp = () => legacyMongoose.disconnect();
  } else {
    const { createApp } = await import("../app.js");
    const { connectDatabase, disconnectDatabase } = await import("../db/connect.js");
    await connectDatabase(mongodbUri);
    app = createApp();
    closeApp = disconnectDatabase;
  }

  const client = new MongoClient(mongodbUri);
  await client.connect();

  return {
    api: request(app),
    db: client.db(dbName),
    close: async () => {
      await client.close();
      await closeApp();
    },
  };
}
