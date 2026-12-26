import { describe, expect, it } from "vitest";
import { isRegistrationOpen } from "./events.js";
import { msmeApplicationSchema } from "./msme.js";

describe("MSME phone numbers", () => {
  const phoneOk = (phone: string) => {
    const result = msmeApplicationSchema.shape.phone.safeParse(phone);
    return result.success;
  };
  it("accepts Indian mobiles and landlines with STD code", () => {
    for (const ok of ["9876543210", "+91 98765 43210", "098765-43210", "080 2345 6789", "08023456789"]) {
      expect(phoneOk(ok), ok).toBe(true);
    }
  });
  it("refuses junk", () => {
    for (const bad of ["+-------", "00000000", "9999999999", "12345", "98765abc10", "1234567890"]) {
      expect(phoneOk(bad), bad).toBe(false);
    }
  });
});

describe("event registration", () => {
  const event = {
    registrationUrl: "https://forms.gle/x",
    endsAt: "2027-01-10T12:00:00.000Z",
    registrationDeadline: "2027-04-10T12:00:00.000Z",
  };
  it("always closes when the event ends, even with a later deadline", () => {
    expect(isRegistrationOpen(event, new Date("2027-01-09T00:00:00Z").getTime())).toBe(true);
    expect(isRegistrationOpen(event, new Date("2027-01-11T00:00:00Z").getTime())).toBe(false);
  });
});
