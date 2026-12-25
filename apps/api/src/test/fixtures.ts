import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import type { TestContext } from "./harness.js";
import { TEST_ADMIN } from "./harness.js";

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export const uniqueEmail = (prefix = "user") => `${prefix}.${randomUUID().slice(0, 8)}@example.com`;

export const newObjectId = () => new ObjectId().toHexString();

export async function registerStudent(ctx: TestContext, overrides: Record<string, unknown> = {}) {
  const body = { name: "Asha Rao", email: uniqueEmail("student"), password: "secret12", ...overrides };
  const res = await ctx.api.post("/api/auth/register").send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token as string, user: res.body.user, password: body.password as string };
}

export async function loginAdmin(ctx: TestContext) {
  const res = await ctx.api
    .post("/api/auth/admin-login")
    .send({ username: TEST_ADMIN.username, password: TEST_ADMIN.password });
  if (res.status !== 200) throw new Error(`admin login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token as string, user: res.body.user };
}

export const validInventoryItem = (overrides: Record<string, unknown> = {}) => ({
  name: "Creality Ender 3",
  description: "FDM 3D printer",
  fee: 150,
  cmritFee: 50,
  quantity: 2,
  available: 2,
  ...overrides,
});

export const validEvent = (overrides: Record<string, unknown> = {}) => ({
  title: "IoT Workshop",
  description: "Hands-on with sensors",
  date: "Oct 12 2026",
  time: "02:00 PM - 05:00 PM",
  venue: "Electronics Lab",
  ...overrides,
});

export const validBooking = (overrides: Record<string, unknown> = {}) => ({
  name: "Asha Rao",
  phone: "9876543210",
  email: "asha@example.com",
  serviceName: "3D Printing",
  fee: 150,
  date: "25 December 2026",
  isCmritStudent: false,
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

export const startupFormData = () => ({
  founderInformation: { name: "Asha Rao", email: "asha@example.com", phone: "9876543210" },
  startupBasics: { name: "Rao Robotics", tagline: "Robots for small warehouses", elevatorPitch: "Affordable robots." },
  productStage: { currentStage: "MVP" },
});
