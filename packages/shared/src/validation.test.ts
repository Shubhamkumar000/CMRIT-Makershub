import { describe, expect, it } from "vitest";
import { createBookingSchema } from "./bookings.js";
import { registerSchema } from "./auth.js";
import { nonNegativeInt, numeric, requiredTrimmedString } from "./validation.js";
import { submitApplicationSchema } from "./startups.js";

const firstError = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? undefined : result.error?.issues[0]?.message;

describe("numeric", () => {
  const schema = numeric("Fee must be a number");
  it.each([150, 0, -5, 1.5, "150", "1.5", ".5", "+3"])("accepts %s", (value) => {
    expect(schema.safeParse(value).success).toBe(true);
  });
  it.each(["", "abc", "1e3", "12abc", null, true])("rejects %s with the given message", (value) => {
    expect(firstError(schema.safeParse(value))).toBe("Fee must be a number");
  });
});

describe("nonNegativeInt", () => {
  const schema = nonNegativeInt("Quantity must be a non-negative integer");
  it.each([0, 3, "0", "12"])("accepts %s", (value) => expect(schema.safeParse(value).success).toBe(true));
  it.each([-1, 1.5, "-1", "1.5", "x"])("rejects %s", (value) => {
    expect(firstError(schema.safeParse(value))).toBe("Quantity must be a non-negative integer");
  });
});

describe("requiredTrimmedString", () => {
  const schema = requiredTrimmedString("Name is required");
  it("trims the value", () => expect(schema.parse("  Asha  ")).toBe("Asha"));
  it.each([undefined, "", "   ", 5])("rejects %s with the same message", (value) => {
    expect(firstError(schema.safeParse(value))).toBe("Name is required");
  });
});

describe("registerSchema", () => {
  const base = { name: "Asha", email: "asha@example.com", password: "secret12" };
  it("accepts optional phone numbers in any locale", () => {
    expect(registerSchema.safeParse({ ...base, phone: "+919876543210" }).success).toBe(true);
    expect(firstError(registerSchema.safeParse({ ...base, phone: "12" }))).toBe("Valid phone number required");
  });
  it("drops unknown fields such as role", () => {
    expect(registerSchema.parse({ ...base, role: "admin" })).not.toHaveProperty("role");
  });
});

describe("createBookingSchema", () => {
  const base = { name: "A", phone: "9876543210", email: "a@b.com", serviceName: "3D", fee: 50, date: "1 Jan" };
  it.each([
    [true, true],
    ["true", true],
    ["1", true],
    [false, false],
    ["0", false],
  ])("reads isCmritStudent %s as %s", (input, expected) => {
    expect(createBookingSchema.parse({ ...base, isCmritStudent: input }).isCmritStudent).toBe(expected);
  });
});

describe("submitApplicationSchema", () => {
  it("requires an object for the form data", () => {
    const body = { applicantType: "student", ventureStage: "idea" };
    expect(firstError(submitApplicationSchema.safeParse(body))).toBe("Application form data is required");
    expect(firstError(submitApplicationSchema.safeParse({ ...body, formData: "text" }))).toBe(
      "Application form data is required",
    );
    expect(submitApplicationSchema.safeParse({ ...body, formData: {} }).success).toBe(true);
  });
});
