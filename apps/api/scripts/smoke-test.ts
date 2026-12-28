// Smoke test of the BUILT API (dist/server.js), as it runs in production: catches bundling problems that
// unit tests (which run the TypeScript sources) cannot, e.g. CommonJS/ESM interop in bundled dependencies.
// Usage: npm run build --workspace @makershub/api && npm run smoke --workspace @makershub/api
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { bookableDateKeys, bookingWindowError, DAILY_SLOTS, makerspaceInstant, weekdayOf } from "@makershub/shared";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

const PORT = 5990;
const BASE = `http://localhost:${PORT}/api`;

// A replica set, like Atlas: bookings use transactions.
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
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
  const adminCookie = admin.headers.get("set-cookie")?.split(";")[0] ?? "";

  const item = await fetch(`${BASE}/inventory`, {
    method: "POST",
    headers: { ...json, Cookie: adminCookie },
    body: JSON.stringify({
      name: "Smoke printer",
      category: "3D printing",
      quantity: 1,
      bookable: true,
      pricePerHour: 100,
    }),
  });
  const itemBody = (await item.json()) as { item?: { id: string } };
  check("admin adds a bookable item", item.status === 201, JSON.stringify(itemBody));

  // The first slot that can be booked from now (Sundays are closed by default).
  const now = new Date();
  const choice = bookableDateKeys(now)
    .filter((date) => weekdayOf(date) !== 0)
    .flatMap((date) => DAILY_SLOTS.map((slot) => ({ date, slot: slot.start })))
    .find(({ date, slot }) => bookingWindowError(makerspaceInstant(date, slot), now) === null)!;
  const booking = await fetch(`${BASE}/bookings`, {
    method: "POST",
    headers: { ...json, Cookie: cookie },
    body: JSON.stringify({ itemId: itemBody.item?.id, date: choice.date, slots: [choice.slot] }),
  });
  const bookingBody = await booking.text();
  check("booking (runs in a transaction)", booking.status === 201 && bookingBody.includes('"total":100'), bookingBody);

  const answers = {
    ideaBasics: {
      title: "Smoke Labs",
      elevatorPitch: "A smoke test for the incubation flow",
      problemStatement: "Releases break without anyone noticing until users complain.",
      targetAudience: "The CMRIT platform team",
    },
    solutionDetails: { ideaDetails: "Run the real server bundle against a real database before every release." },
    teamCollaboration: { teamType: "Solo" },
    interestCommitment: { hoursPerWeek: 5 },
    supportNeeded: { supportOptions: ["Mentorship"] },
    finalFilter: { whySelect: "It catches problems before they reach production." },
  };
  const application = await fetch(`${BASE}/applications`, {
    method: "POST",
    headers: { ...json, Cookie: cookie },
    body: JSON.stringify({ track: "idea", answers, consent: true }),
  });
  const applicationBody = (await application.json()) as { application?: { id: string } };
  const incubated = await fetch(`${BASE}/applications/${applicationBody.application?.id}/incubate`, {
    method: "POST",
    headers: { ...json, Cookie: adminCookie },
    body: "{}",
  });
  const mine = await fetch(`${BASE}/startups/mine`, { headers: { Cookie: cookie } });
  check(
    "apply, incubate and open the startup dashboard",
    application.status === 201 && incubated.status === 201 && (await mine.text()).includes("Smoke Labs"),
    `${application.status} ${incubated.status}`,
  );
  check("public startup feed", (await fetch(`${BASE}/startups/feed`)).ok);
} finally {
  server.kill("SIGTERM");
  await mongo.stop();
}

process.exit(failed ? 1 : 0);
