import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { TEST_ADMIN, type Agent, type TestContext } from "./harness.js";

export const uniqueEmail = (prefix = "user", domain = "example.com") =>
  `${prefix}.${randomUUID().slice(0, 8)}@${domain}`;

export const newObjectId = () => new ObjectId().toHexString();

export const TEST_PASSWORD = "Secret123";

type MemberType = "student" | "faculty" | "visitor";

// A valid registration body for each account type.
export const registrationFor = (accountType: MemberType, overrides: Record<string, unknown> = {}) => {
  const common = { name: "Asha Rao", phone: "9876543210", password: TEST_PASSWORD };
  const byType = {
    student: { email: uniqueEmail("student", "cmrit.ac.in"), usn: "1CR22CS001" },
    faculty: { email: uniqueEmail("faculty", "cmrit.ac.in"), department: "CSE", hodName: "Dr. Mehta" },
    visitor: { email: uniqueEmail("visitor"), institution: "RVCE", place: "Bengaluru", visitPurpose: "Hackathon" },
  }[accountType];
  return { accountType, ...common, ...byType, ...overrides };
};

// Registers an account and returns a client that is logged in as it.
export async function registerMember(
  ctx: TestContext,
  accountType: MemberType = "student",
  overrides: Record<string, unknown> = {},
) {
  const body = registrationFor(accountType, overrides);
  const registered = await ctx.api.post("/api/auth/register").send(body);
  if (registered.status !== 201)
    throw new Error(`register failed: ${registered.status} ${JSON.stringify(registered.body)}`);

  const agent = ctx.agent();
  const login = await agent.post("/api/auth/login").send({ email: body.email, password: body.password });
  if (login.status !== 200) throw new Error(`login failed: ${login.status} ${JSON.stringify(login.body)}`);
  return { agent, user: login.body.user, email: body.email as string, password: body.password as string };
}

export const registerStudent = (ctx: TestContext, overrides: Record<string, unknown> = {}) =>
  registerMember(ctx, "student", overrides);

// Returns a client logged in as the configured admin.
export async function loginAdmin(ctx: TestContext) {
  const agent = ctx.agent();
  const res = await agent
    .post("/api/auth/admin-login")
    .send({ username: TEST_ADMIN.username, password: TEST_ADMIN.password });
  if (res.status !== 200) throw new Error(`admin login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.user };
}

export const validItem = (overrides: Record<string, unknown> = {}) => ({
  name: "Laser cutter",
  description: "CO2 laser, 600 x 400 mm bed",
  category: "Machines",
  location: "Fabrication lab",
  quantity: 2,
  bookable: true,
  pricePerHour: 150,
  ...overrides,
});

// Adds a catalogue item as the admin and returns it.
export async function addItem(admin: { agent: { post: Agent["post"] } }, overrides: Record<string, unknown> = {}) {
  const res = await admin.agent.post("/api/inventory").send(validItem(overrides));
  if (res.status !== 201) throw new Error(`add item failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.item as { id: string; name: string };
}

export const validEvent = (overrides: Record<string, unknown> = {}) => ({
  title: "IoT Workshop",
  description: "Hands-on with sensors",
  date: "Oct 12 2026",
  time: "02:00 PM - 05:00 PM",
  venue: "Electronics Lab",
  ...overrides,
});

export const validMsme = (overrides: Record<string, unknown> = {}) => ({
  businessName: "Rao Robotics",
  founderName: "Asha Rao",
  email: "biz@example.com",
  phone: "9876543210",
  udyamNumber: "UDYAM-KR-03-0012345",
  registrationDate: "2025-04-01",
  businessType: "LLP",
  sector: "Robotics",
  productService: "Warehouse robots",
  description: "We build small warehouse robots.",
  businessStage: "Prototype",
  ...overrides,
});

export const validResource = (overrides: Record<string, unknown> = {}) => ({
  title: "Startup India Seed Fund",
  shortDescription: "Seed funding scheme overview",
  category: "Government Schemes & Grants",
  type: "Guide",
  ...overrides,
});

// A complete, minimal "I have an idea" application.
export const ideaAnswers = (overrides: Record<string, Record<string, unknown>> = {}) => ({
  ideaBasics: {
    title: "Compostly",
    elevatorPitch: "A smart bin that tells you when compost is ready",
    problemStatement: "Home composting fails because people cannot tell when the compost is ready.",
    targetAudience: "Apartment dwellers in Bengaluru",
  },
  personalInfo: { linkedin: "https://linkedin.com/in/asha-secret-profile", collegeDeptYear: "CMRIT / CSE / 3rd year" },
  solutionDetails: { ideaDetails: "Moisture and temperature sensors with a simple phone app." },
  teamCollaboration: { teamType: "Solo" },
  interestCommitment: { hoursPerWeek: 10 },
  supportNeeded: { supportOptions: ["Mentorship", "Tech help"] },
  finalFilter: { whySelect: "I have already built two prototypes on my own." },
  ...overrides,
});

export async function submitIdea(agent: Agent, overrides: Record<string, Record<string, unknown>> = {}) {
  const res = await agent
    .post("/api/applications")
    .send({ track: "idea", answers: ideaAnswers(overrides), consent: true });
  if (res.status !== 201) throw new Error(`submit failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.application as { id: string; reference: string; status: string };
}

// A student whose idea the admin has incubated: returns the founder's client and the new startup.
export async function incubatedStartup(
  ctx: TestContext,
  admin: { agent: Agent },
  options: { accountType?: MemberType; name?: string; overrides?: Record<string, unknown> } = {},
) {
  const founder = await registerMember(ctx, options.accountType ?? "student", {
    name: options.name ?? "Asha Rao",
    ...options.overrides,
  });
  const application = await submitIdea(founder.agent);
  const res = await admin.agent.post(`/api/applications/${application.id}/incubate`).send({});
  if (res.status !== 201) throw new Error(`incubate failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { founder, application, startup: res.body.startup as { id: string; slug: string } };
}

// Modules that read the configuration when imported: load them only after setupTestApp has set the environment.
export async function loadTestTools() {
  const [mailer, ai, jobs] = await Promise.all([
    import("../lib/mailer.js"),
    import("../modules/ai/ai.provider.js"),
    import("../modules/jobs/job.service.js"),
  ]);
  return {
    getOutbox: mailer.getOutbox,
    clearOutbox: mailer.clearOutbox,
    setAiProviderForTests: ai.setAiProviderForTests,
    runDueJobs: jobs.runDueJobs,
  };
}
export type TestTools = Awaited<ReturnType<typeof loadTestTools>>;
