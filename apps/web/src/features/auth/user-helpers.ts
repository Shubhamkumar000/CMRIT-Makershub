import type { AuthUser } from "@makershub/shared";

export const isAdminUser = (user: AuthUser | null) => user?.accountType === "admin";
export const isMsmeOwner = (user: AuthUser | null) => Boolean(user?.roles.includes("msme"));

// Where "My dashboard" goes for this user.
export const dashboardPathFor = (user: AuthUser) => (isAdminUser(user) ? "/admin/dashboard" : "/student/dashboard");
