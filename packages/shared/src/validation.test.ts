import { describe, expect, it } from "vitest";
import { createBookingSchema } from "./bookings.js";
import { registerSchema } from "./accounts.js";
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
  const student = {
    accountType: "student",
    name: " Asha Rao ",
    email: "Asha.Rao@CMRIT.ac.in",
    phone: "+919876543210",
    usn: "1CR22CS001",
    password: "Secret123",
  };

  it("accepts a student with a college email and normalises it", () => {
    const parsed = registerSchema.parse(student);
    expect(parsed).toMatchObject({ name: "Asha Rao", email: "asha.rao@cmrit.ac.in" });
  });

  it("requires a college email for students and faculty, but not visitors", () => {
    expect(firstError(registerSchema.safeParse({ ...student, email: "asha@gmail.com" }))).toBe(
      "Use your @cmrit.ac.in email address",
    );
    const faculty = { ...student, accountType: "faculty", department: "CSE", hodName: "Dr. Rao", email: "a@gmail.com" };
    expect(registerSchema.safeParse(faculty).success).toBe(false);
    const visitor = {
      accountType: "visitor",
      name: "Ravi",
      email: "ravi@gmail.com",
      phone: "9876543210",
      institution: "RVCE",
      place: "Bengaluru",
      visitPurpose: "Hackathon",
      password: "Secret123",
    };
    expect(registerSchema.safeParse(visitor).success).toBe(true);
  });

  it("requires the type-specific details", () => {
    expect(firstError(registerSchema.safeParse({ ...student, usn: " " }))).toBe("USN is required");
    const faculty = { ...student, accountType: "faculty", department: "Physics", hodName: "Dr. Rao" };
    expect(firstError(registerSchema.safeParse(faculty))).toBe("Choose your department");
    expect(firstError(registerSchema.safeParse({ ...student, accountType: "admin" }))).toBe(
      "Choose Student, Faculty or Others",
    );
  });

  it.each(["short1A", "alllowercase1", "ALLUPPERCASE1", "NoNumbersHere"])(
    "rejects the weak password %s",
    (password) => {
      expect(firstError(registerSchema.safeParse({ ...student, password }))).toMatch(/at least 8 characters/);
    },
  );

  it("requires a valid phone number and drops unknown fields", () => {
    expect(firstError(registerSchema.safeParse({ ...student, phone: "12" }))).toBe("Enter a valid phone number");
    expect(registerSchema.parse({ ...student, roles: ["msme"], accountType: "student" })).not.toHaveProperty("roles");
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
