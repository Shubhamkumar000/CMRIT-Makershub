import { describe, expect, it } from "vitest";
import { planAccountUpgrade } from "./account-migration.js";

describe("planAccountUpgrade", () => {
  it("turns the legacy admin into the admin account type", () => {
    expect(planAccountUpgrade({ role: "admin", name: "Admin", email: "admin@cmrit.ac.in" })).toEqual({
      accountType: "admin",
      emailVerified: true,
      roles: [],
      status: "active",
      searchText: "admin admin@cmrit.ac.in",
    });
  });

  it("keeps MSME owners' access as a role and leaves the account type for the user to choose", () => {
    const plan = planAccountUpgrade({ role: "msme", name: "Owner", email: "o@example.com" });
    expect(plan?.roles).toEqual(["msme"]);
    expect(plan?.accountType).toBeUndefined();
    expect(planAccountUpgrade({ role: "msme", roles: [], name: "Owner", email: "o@example.com" })?.roles).toEqual([
      "msme",
    ]);
  });

  it("does nothing for an account that is already up to date (idempotent)", () => {
    const current = {
      accountType: "student",
      roles: ["msme"],
      status: "active",
      emailVerified: true,
      name: "Asha",
      email: "a@cmrit.ac.in",
      usn: "1CR22CS001",
      searchText: "asha a@cmrit.ac.in 1cr22cs001",
      role: "msme",
    };
    expect(planAccountUpgrade(current)).toBeNull();
  });
});
