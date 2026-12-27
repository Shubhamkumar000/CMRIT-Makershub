import { createHash } from "node:crypto";
import "dotenv/config";
import { z } from "zod";

// Admin passwords that have been published and must never be accepted: the old default from the
// original README/SETUP, and the placeholder that replaced it when the history was cleaned.
// Kept as SHA-256 digests so the leaked value itself never appears in the code again.
const KNOWN_WEAK_ADMIN_PASSWORD_DIGESTS = new Set([
  "49c6e29eacf7f6d0bcb070a2391f6f053035eb5cf72b9b606f33b83157eed1bc",
  "668efd594ee4acc7cdf647645c31e934375de5034db41195dce59f6db1e38437",
]);
const isKnownWeakAdminPassword = (value: string) =>
  KNOWN_WEAK_ADMIN_PASSWORD_DIGESTS.has(createHash("sha256").update(value).digest("hex"));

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

    // JWT_SECRET is no longer used (logins are server-side sessions, see docs/decisions/0005); it is ignored if set.

    ADMIN_USERNAME: optionalTrimmed,
    ADMIN_EMAIL: optionalTrimmed,
    // Not trimmed: a password may legitimately start or end with whitespace.
    ADMIN_PASSWORD: z
      .string({ error: "is required" })
      .min(1, "is required")
      .refine((value) => value.length >= MIN_ADMIN_PASSWORD_LENGTH, {
        message: `must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`,
      })
      .refine((value) => !isKnownWeakAdminPassword(value), {
        message: "is a publicly known default. Choose a new one",
      }),

    CORS_ORIGINS: commaList,
    // Public URL of the web app, used in links inside emails (e.g. https://cmrit-makershub.vercel.app).
    APP_URL: optionalTrimmed,

    // Accounts must click the emailed link before they can log in. Needs working email (SMTP).
    REQUIRE_EMAIL_VERIFICATION: z.enum(["true", "false"]).default("false"),
    SESSION_TTL_DAYS: positiveInt(30),
    // "memory" keeps emails in an in-process outbox instead of sending them (tests only).
    EMAIL_TRANSPORT: z.enum(["smtp", "memory"]).default("smtp"),

    RATE_LIMIT_WINDOW_MS: positiveInt(15 * 60 * 1000),
    RATE_LIMIT_MAX: positiveInt(2000),
    AUTH_RATE_LIMIT_MAX: positiveInt(30),
    // Register, forgot-password and resend-verification (they send email): requests per IP per window.
    EMAIL_RATE_LIMIT_MAX: positiveInt(60),
    // Proxies in front of the API that add X-Forwarded-For: 1 when the browser calls Render directly,
    // 2 in production, where Vercel forwards /api/* to Render (so the visitor's own IP is used for limits).
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
    PUBLIC_FORM_RATE_LIMIT_MAX: positiveInt(5),

    CLOUDINARY_CLOUD_NAME: optionalTrimmed,
    CLOUDINARY_API_KEY: optionalTrimmed,
    CLOUDINARY_API_SECRET: optionalTrimmed,

    // AI summaries of applications and mentor suggestions. Without a key the platform works without them.
    ANTHROPIC_API_KEY: optionalTrimmed,
    AI_MODEL: optionalTrimmed,
    // Background jobs (AI summaries) run inside the API process every few seconds while it is awake.
    JOB_WORKER: z.enum(["on", "off"]).default("on"),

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
    if (env.NODE_ENV === "production" && !env.APP_URL) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "is required in production (the web app's URL)" });
    }
    if (env.EMAIL_TRANSPORT === "memory" && env.NODE_ENV !== "test") {
      ctx.addIssue({ code: "custom", path: ["EMAIL_TRANSPORT"], message: '"memory" is only allowed in tests' });
    }
    const smtpConfigured = Boolean((env.SMTP_USER ?? env.EMAIL_USER) && (env.SMTP_PASS ?? env.EMAIL_PASS));
    if (env.REQUIRE_EMAIL_VERIFICATION === "true" && env.EMAIL_TRANSPORT === "smtp" && !smtpConfigured) {
      ctx.addIssue({
        code: "custom",
        path: ["REQUIRE_EMAIL_VERIFICATION"],
        message: "needs email to be set up (SMTP_USER and SMTP_PASS)",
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
  const smtpUser = e.SMTP_USER ?? e.EMAIL_USER;
  const smtpPass = e.SMTP_PASS ?? e.EMAIL_PASS;

  return Object.freeze({
    env: e.NODE_ENV,
    isProduction: e.NODE_ENV === "production",
    isTest: e.NODE_ENV === "test",
    port: e.PORT,
    logLevel: e.LOG_LEVEL ?? (e.NODE_ENV === "test" ? "silent" : e.NODE_ENV === "production" ? "info" : "debug"),
    mongodbUri: e.MONGODB_URI,
    dnsServers: e.DNS_SERVERS,
    admin: Object.freeze({
      username: e.ADMIN_USERNAME ?? "admin",
      email: (e.ADMIN_EMAIL ?? "admin@cmrit.ac.in").toLowerCase(),
      password: e.ADMIN_PASSWORD,
    }),
    corsOrigins: e.CORS_ORIGINS,
    trustProxyHops: e.TRUST_PROXY_HOPS,
    appUrl: (e.APP_URL ?? "http://localhost:8080").replace(/\/+$/, ""),
    sessionTtlMs: e.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    requireEmailVerification: e.REQUIRE_EMAIL_VERIFICATION === "true",
    rateLimit: Object.freeze({
      windowMs: e.RATE_LIMIT_WINDOW_MS,
      max: e.RATE_LIMIT_MAX,
      authMax: e.AUTH_RATE_LIMIT_MAX,
      emailMax: e.EMAIL_RATE_LIMIT_MAX,
      publicFormMax: e.PUBLIC_FORM_RATE_LIMIT_MAX,
    }),
    cloudinary:
      e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET
        ? Object.freeze({
            cloudName: e.CLOUDINARY_CLOUD_NAME,
            apiKey: e.CLOUDINARY_API_KEY,
            apiSecret: e.CLOUDINARY_API_SECRET,
          })
        : null,
    ai: Object.freeze({
      enabled: Boolean(e.ANTHROPIC_API_KEY),
      apiKey: e.ANTHROPIC_API_KEY,
      model: e.AI_MODEL ?? "claude-opus-5-5",
    }),
    jobWorker: e.JOB_WORKER === "on" && e.NODE_ENV !== "test",
    email: Object.freeze({
      transport: e.EMAIL_TRANSPORT,
      // Emails can actually be delivered: SMTP credentials are present, or the test outbox is used.
      enabled: e.EMAIL_TRANSPORT === "memory" || Boolean(smtpUser && smtpPass),
    }),
    smtp: Object.freeze({
      host: e.SMTP_HOST ?? "smtp.gmail.com",
      port: smtpPort,
      secure: e.SMTP_SECURE === "true" || smtpPort === 465,
      user: smtpUser,
      pass: smtpPass,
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
