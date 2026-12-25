import "dotenv/config";
import { z } from "zod";

// Values that have been published (old README/SETUP, git history) and must never be accepted.
const KNOWN_WEAK_JWT_SECRETS = new Set(["your-super-secret-jwt-key-change-this-in-production"]);
const KNOWN_WEAK_ADMIN_PASSWORDS = new Set(["REDACTED_PASSWORD"]);

export const MIN_JWT_SECRET_LENGTH = 32;
export const MIN_ADMIN_PASSWORD_LENGTH = 12;

const optionalTrimmed = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const commaList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

const positiveInt = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value.trim() === "") return fallback;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        ctx.addIssue({ code: "custom", message: "must be a positive integer" });
        return z.NEVER;
      }
      return parsed;
    });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: positiveInt(5000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),

    MONGODB_URI: z.string({ error: "is required" }).trim().min(1, "is required"),
    // Optional DNS resolvers (e.g. "8.8.8.8,1.1.1.1") for networks whose DNS cannot resolve mongodb+srv records.
    DNS_SERVERS: commaList,

    JWT_SECRET: z
      .string({ error: "is required" })
      .trim()
      .min(1, "is required")
      .refine((value) => value.length >= MIN_JWT_SECRET_LENGTH, {
        message: `must be at least ${MIN_JWT_SECRET_LENGTH} characters (generate one with: openssl rand -base64 48)`,
      })
      .refine((value) => !KNOWN_WEAK_JWT_SECRETS.has(value), {
        message: "is a publicly known placeholder. Generate a new one with: openssl rand -base64 48",
      }),

    ADMIN_USERNAME: optionalTrimmed,
    ADMIN_EMAIL: optionalTrimmed,
    // Not trimmed: a password may legitimately start or end with whitespace.
    ADMIN_PASSWORD: z
      .string({ error: "is required" })
      .min(1, "is required")
      .refine((value) => value.length >= MIN_ADMIN_PASSWORD_LENGTH, {
        message: `must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`,
      })
      .refine((value) => !KNOWN_WEAK_ADMIN_PASSWORDS.has(value), {
        message: "is a publicly known default. Choose a new one",
      }),

    CORS_ORIGINS: commaList,

    RATE_LIMIT_WINDOW_MS: positiveInt(15 * 60 * 1000),
    RATE_LIMIT_MAX: positiveInt(300),
    AUTH_RATE_LIMIT_MAX: positiveInt(30),

    CLOUDINARY_CLOUD_NAME: optionalTrimmed,
    CLOUDINARY_API_KEY: optionalTrimmed,
    CLOUDINARY_API_SECRET: optionalTrimmed,

    SMTP_HOST: optionalTrimmed,
    SMTP_PORT: positiveInt(587),
    SMTP_SECURE: optionalTrimmed,
    SMTP_USER: optionalTrimmed,
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: optionalTrimmed,
    // Older variable names, still accepted.
    EMAIL_USER: optionalTrimmed,
    EMAIL_PASS: z.string().optional(),
    EMAIL_FROM: optionalTrimmed,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "is required in production (comma-separated list of allowed frontend URLs)",
      });
    }
  });

export class ConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid server configuration:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

export type AppConfig = ReturnType<typeof parseConfig>;

// Pure: validates an environment object and returns the typed configuration. Throws ConfigError.
export function parseConfig(env: Record<string, string | undefined>) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join(".") || "config"} ${issue.message}`);
    throw new ConfigError(problems);
  }
  const e = result.data;
  const smtpPort = e.SMTP_PORT;

  return Object.freeze({
    env: e.NODE_ENV,
    isProduction: e.NODE_ENV === "production",
    isTest: e.NODE_ENV === "test",
    port: e.PORT,
    logLevel: e.LOG_LEVEL ?? (e.NODE_ENV === "test" ? "silent" : e.NODE_ENV === "production" ? "info" : "debug"),
    mongodbUri: e.MONGODB_URI,
    dnsServers: e.DNS_SERVERS,
    jwtSecret: e.JWT_SECRET,
    admin: Object.freeze({
      username: e.ADMIN_USERNAME ?? "admin",
      email: (e.ADMIN_EMAIL ?? "admin@cmrit.ac.in").toLowerCase(),
      password: e.ADMIN_PASSWORD,
    }),
    corsOrigins: e.CORS_ORIGINS,
    rateLimit: Object.freeze({
      windowMs: e.RATE_LIMIT_WINDOW_MS,
      max: e.RATE_LIMIT_MAX,
      authMax: e.AUTH_RATE_LIMIT_MAX,
    }),
    cloudinary:
      e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET
        ? Object.freeze({
            cloudName: e.CLOUDINARY_CLOUD_NAME,
            apiKey: e.CLOUDINARY_API_KEY,
            apiSecret: e.CLOUDINARY_API_SECRET,
          })
        : null,
    smtp: Object.freeze({
      host: e.SMTP_HOST ?? "smtp.gmail.com",
      port: smtpPort,
      secure: e.SMTP_SECURE === "true" || smtpPort === 465,
      user: e.SMTP_USER ?? e.EMAIL_USER,
      pass: e.SMTP_PASS ?? e.EMAIL_PASS,
      from: e.SMTP_FROM ?? e.EMAIL_FROM ?? '"CMRIT Makerspace" <noreply@cmrit.ac.in>',
    }),
  });
}

function loadConfig(): AppConfig {
  try {
    return parseConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`❌ ${error.message}\nRefusing to start. See apps/api/.env.example.`);
      process.exit(1);
    }
    throw error;
  }
}

export const config: AppConfig = loadConfig();
