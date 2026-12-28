import { randomUUID } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import request from "supertest";
import { inject } from "vitest";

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
  APP_URL: "http://localhost:8080",
  // Emails go to an in-memory outbox (see lib/mailer getOutbox) instead of being sent.
  EMAIL_TRANSPORT: "memory",
  // Rate limits apply in every environment; keep them out of the way except in tests that check them.
  RATE_LIMIT_MAX: "100000",
  AUTH_RATE_LIMIT_MAX: "100000",
  EMAIL_RATE_LIMIT_MAX: "100000",
  PUBLIC_FORM_RATE_LIMIT_MAX: "100000",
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
  // Tests use a fake AI provider (see modules/ai/ai.provider setAiProviderForTests); never the real service.
  ANTHROPIC_API_KEY: "",
};

export type Agent = ReturnType<typeof request.agent>;

export type TestContext = {
  // Anonymous requests (no cookies kept).
  api: ReturnType<typeof request>;
  // A new browser-like client that keeps its session cookie between requests.
  agent: () => Agent;
  db: Db;
  close: () => Promise<void>;
};

// Starts the API against a fresh database. Environment overrides apply before the app's config loads.
export async function setupTestApp(envOverrides: Record<string, string> = {}): Promise<TestContext> {
  const dbName = `test_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  // The replica set URI carries options (?replicaSet=...), so the database name goes into the path.
  const uri = new URL(inject("mongoUri"));
  uri.pathname = `/${dbName}`;
  const mongodbUri = uri.toString();
  Object.assign(process.env, TEST_ENV, { MONGODB_URI: mongodbUri }, envOverrides);

  const { createApp } = await import("../app.js");
  const { connectDatabase, disconnectDatabase } = await import("../db/connect.js");
  await connectDatabase(mongodbUri);
  const app = createApp();

  const client = new MongoClient(mongodbUri);
  await client.connect();

  return {
    api: request(app),
    agent: () => request.agent(app),
    db: client.db(dbName),
    close: async () => {
      await client.close();
      await disconnectDatabase();
    },
  };
}
