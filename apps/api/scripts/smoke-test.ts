// Smoke test of the BUILT API (dist/server.js), as it runs in production: catches bundling problems that
// unit tests (which run the TypeScript sources) cannot, e.g. CommonJS/ESM interop in bundled dependencies.
// Usage: npm run build --workspace @makershub/api && npm run smoke --workspace @makershub/api
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { MongoMemoryServer } from "mongodb-memory-server-core";

const PORT = 5990;
const BASE = `http://localhost:${PORT}/api`;

const mongo = await MongoMemoryServer.create();
const server = spawn("node", ["dist/server.js"], {
  env: {
    PATH: process.env.PATH,
    NODE_ENV: "production",
    PORT: String(PORT),
    MONGODB_URI: mongo.getUri("smoke"),
    JWT_SECRET: "smoke-test-secret-that-is-longer-than-32-chars",
    ADMIN_PASSWORD: "Smoke-Test-Admin-1",
    CORS_ORIGINS: "http://localhost",
    APP_URL: "http://localhost",
    LOG_LEVEL: "warn",
  },
  stdio: ["ignore", "inherit", "inherit"],
});

let failed = false;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failed = true;
};

try {
  for (let i = 0; i < 50; i++) {
    if ((await fetch(`${BASE}/health`).catch(() => null))?.ok) break;
    await sleep(200);
  }
  check("health", (await fetch(`${BASE}/health`)).ok);

  const body = {
    accountType: "student",
    name: "Smoke Student",
    email: "smoke.student@cmrit.ac.in",
    phone: "+919876543210",
    usn: "1CR22CS001",
    password: "Smoke1234",
  };
  const json = { "Content-Type": "application/json" };
  const registered = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: json,
    body: JSON.stringify(body),
  });
  check("register (validates the phone number)", registered.status === 201, await registered.text());

  const login = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ email: body.email, password: body.password }),
  });
  check("login", login.status === 200, await login.text());
  const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";

  const me = await fetch(`${BASE}/users/me`, { headers: { Cookie: cookie } });
  check("session cookie works", me.status === 200, await me.text());

  const admin = await fetch(`${BASE}/auth/admin-login`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ username: "admin", password: "Smoke-Test-Admin-1" }),
  });
  check("admin login", admin.status === 200, await admin.text());
} finally {
  server.kill("SIGTERM");
  await mongo.stop();
}

process.exit(failed ? 1 : 0);
