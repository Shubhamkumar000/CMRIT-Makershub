import type { UserDocument } from "./user.model.js";

// Accounts created before account types had a single `role` ("student" | "admin" | "msme").
// Brings such an account up to date where that can be done safely; returns true if it changed.
// Students still choose their account type themselves, via "Complete your profile".
export function upgradeLegacyAccount(user: UserDocument): boolean {
  let changed = false;
  if (user.role === "msme" && !user.roles.includes("msme")) {
    user.roles.push("msme");
    changed = true;
  }
  if (user.role === "admin" && user.accountType !== "admin") {
    user.accountType = "admin";
    changed = true;
  }
  return changed;
}
