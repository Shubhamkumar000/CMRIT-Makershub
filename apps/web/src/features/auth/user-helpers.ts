import type { AuthUser } from "@makershub/shared";

export const isAdminUser = (user: AuthUser | null) => user?.accountType === "admin";
export const isMsmeOwner = (user: AuthUser | null) => Boolean(user?.roles.includes("msme"));

// Where "My dashboard" (and logging in) goes for this user. An account created for an MSME partner (a visitor
// whose role is MSME) lands on the business dashboard; a student who also runs an MSME keeps the member dashboard,
// which links to the business one.
export const dashboardPathFor = (user: AuthUser) => {
  if (isAdminUser(user)) return "/admin";
  if (isMsmeOwner(user) && user.accountType === "visitor") return "/business";
  return "/dashboard";
};
