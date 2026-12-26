import { beforeAll, describe, expect, it } from "vitest";
import { TEST_ENV } from "../test/harness.js";
import type * as EnvModule from "./env.js";

let parseConfig: typeof EnvModule.parseConfig;
let ConfigError: typeof EnvModule.ConfigError;

const valid: Record<string, string | undefined> = {
  ...TEST_ENV,
  MONGODB_URI: "mongodb://localhost:27017/test",
  // Use the defaults for these in this file.
  RATE_LIMIT_MAX: undefined,
  AUTH_RATE_LIMIT_MAX: undefined,
  PUBLIC_FORM_RATE_LIMIT_MAX: undefined,
};

beforeAll(async () => {
  // Importing env.ts validates process.env immediately, so give it a valid environment first.
  for (const [key, value] of Object.entries(valid)) if (value !== undefined) process.env[key] = value;
  ({ parseConfig, ConfigError } = await import("./env.js"));
});

const problemsFor = (overrides: Record<string, string | undefined>) => {
  try {
    parseConfig({ ...valid, ...overrides });
    return [];
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
};

describe("parseConfig", () => {
  it("accepts a valid configuration and applies defaults", () => {
    const config = parseConfig(valid);
    expect(config.port).toBe(5000);
    expect(config.admin).toMatchObject({ username: "admin", email: "admin@cmrit.ac.in" });
    expect(config.cloudinary).toBeNull();
    expect(config.rateLimit).toEqual({ windowMs: 900_000, max: 300, authMax: 30, publicFormMax: 5 });
  });

  it.each([
    [{ MONGODB_URI: undefined }, /MONGODB_URI is required/],
    [{ JWT_SECRET: undefined }, /JWT_SECRET is required/],
    [{ JWT_SECRET: "too-short" }, /JWT_SECRET must be at least 32/],
    [{ JWT_SECRET: "your-super-secret-jwt-key-change-this-in-production" }, /publicly known placeholder/],
    [{ ADMIN_PASSWORD: undefined }, /ADMIN_PASSWORD is required/],
    [{ ADMIN_PASSWORD: "short" }, /ADMIN_PASSWORD must be at least 12/],
    [{ ADMIN_PASSWORD: "REDACTED_PASSWORD" }, /publicly known default/],
    [{ NODE_ENV: "production", CORS_ORIGINS: "" }, /CORS_ORIGINS is required in production/],
    [{ PORT: "abc" }, /PORT must be a positive integer/],
    [
      { NODE_ENV: "production", CORS_ORIGINS: "https://a.com", APP_URL: undefined, EMAIL_TRANSPORT: "smtp" },
      /APP_URL is required in production/,
    ],
    [{ NODE_ENV: "development", EMAIL_TRANSPORT: "memory" }, /"memory" is only allowed in tests/],
    [
      { REQUIRE_EMAIL_VERIFICATION: "true", EMAIL_TRANSPORT: "smtp", SMTP_USER: "", SMTP_PASS: "" },
      /REQUIRE_EMAIL_VERIFICATION needs email to be set up/,
    ],
  ])("rejects unsafe configuration %#", (overrides, problem) => {
    expect(problemsFor(overrides).join("\n")).toMatch(problem);
  });

  it("allows development without CORS_ORIGINS and parses lists", () => {
    const config = parseConfig({
      ...valid,
      NODE_ENV: "development",
      EMAIL_TRANSPORT: "smtp",
      CORS_ORIGINS: " https://a.com , https://b.com ,",
      DNS_SERVERS: "8.8.8.8,1.1.1.1",
    });
    expect(config.corsOrigins).toEqual(["https://a.com", "https://b.com"]);
    expect(config.dnsServers).toEqual(["8.8.8.8", "1.1.1.1"]);
  });

  it("enables Cloudinary only when fully configured, and accepts legacy email variable names", () => {
    expect(parseConfig({ ...valid, CLOUDINARY_CLOUD_NAME: "x", CLOUDINARY_API_KEY: "k" }).cloudinary).toBeNull();
    const config = parseConfig({
      ...valid,
      CLOUDINARY_CLOUD_NAME: "x",
      CLOUDINARY_API_KEY: "k",
      CLOUDINARY_API_SECRET: "s",
      SMTP_USER: undefined,
      EMAIL_USER: "mailer@example.com",
      SMTP_PORT: "465",
    });
    expect(config.cloudinary).toEqual({ cloudName: "x", apiKey: "k", apiSecret: "s" });
    expect(config.smtp).toMatchObject({ user: "mailer@example.com", port: 465, secure: true });
  });
});
