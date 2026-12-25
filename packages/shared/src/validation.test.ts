import { describe, expect, it } from "vitest";
import { createBookingSchema } from "./bookings.js";
import { createItemSchema, updateItemSchema } from "./inventory.js";
import { createTicketSchema } from "./tickets.js";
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
  const base = { itemId: "a".repeat(24), date: "2026-12-28", slots: ["08:00"] };
  it.each([
    [true, true],
    ["true", true],
    ["1", true],
    [false, false],
    ["0", false],
    [undefined, false],
  ])("reads applyOffer %s as %s", (input, expected) => {
    expect(createBookingSchema.parse({ ...base, applyOffer: input }).applyOffer).toBe(expected);
  });

  it("drops a price sent by the browser", () => {
    expect(createBookingSchema.parse({ ...base, fee: 1, total: 1 })).not.toHaveProperty("fee");
  });

  it("rejects unknown slots, impossible dates and empty selections", () => {
    expect(firstError(createBookingSchema.safeParse({ ...base, slots: ["10:00"] }))).toBe("Unknown time slot");
    expect(firstError(createBookingSchema.safeParse({ ...base, date: "2026-02-30" }))).toBe(
      "Pick a valid date (YYYY-MM-DD)",
    );
    expect(firstError(createBookingSchema.safeParse({ ...base, slots: [] }))).toBe("Pick at least one time slot");
  });
});

describe("item schemas", () => {
  const item = { name: "Laser cutter", category: "Machines", quantity: 2 };

  it("fills defaults on create", () => {
    expect(createItemSchema.parse(item)).toMatchObject({
      description: "",
      location: "",
      parentId: null,
      unitsOutOfService: 0,
      bookable: false,
      pricePerHour: null,
      reportable: true,
    });
  });

  it("needs a price for bookable items and keeps out-of-service within the quantity", () => {
    expect(firstError(createItemSchema.safeParse({ ...item, bookable: true }))).toBe(
      "Set a price per hour for a bookable item (0 for free)",
    );
    expect(createItemSchema.parse({ ...item, bookable: true, pricePerHour: 0 }).pricePerHour).toBe(0);
    expect(firstError(createItemSchema.safeParse({ ...item, unitsOutOfService: 3 }))).toBe(
      "Units out of service cannot be more than the quantity",
    );
  });

  it("applies no defaults on update, so only the fields sent change", () => {
    expect(updateItemSchema.parse({ quantity: "5" })).toEqual({ quantity: 5 });
    expect(firstError(updateItemSchema.safeParse({}))).toBe("Nothing to update");
    expect(firstError(updateItemSchema.safeParse({ pricePerHour: 12.5 }))).toBe(
      "Price per hour must be a whole number of rupees",
    );
  });
});

describe("createTicketSchema", () => {
  const ticket = { title: "Projector dead", description: "No picture at all on the screen" };

  it("needs a catalogue item or a location", () => {
    expect(firstError(createTicketSchema.safeParse(ticket))).toBe("Say where the issue is");
    expect(createTicketSchema.parse({ ...ticket, location: "Room 301" }).itemId).toBeNull();
    expect(createTicketSchema.parse({ ...ticket, itemId: "b".repeat(24) }).location).toBe("");
  });

  it("allows at most three photos and ignores a priority sent by the member", () => {
    const photos = ["https://x.test/1.jpg", "https://x.test/2.jpg", "https://x.test/3.jpg", "https://x.test/4.jpg"];
    expect(firstError(createTicketSchema.safeParse({ ...ticket, location: "Lab", photos }))).toBe(
      "Attach at most 3 photos",
    );
    expect(createTicketSchema.parse({ ...ticket, location: "Lab", priority: "urgent" })).not.toHaveProperty("priority");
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
