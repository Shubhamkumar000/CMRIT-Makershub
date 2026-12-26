import type { StartupView, StartupViewerRole } from "@makershub/shared";
import { createContext, useContext } from "react";

export type StartupContextValue = {
  startup: StartupView;
  // The id, used in API paths (works for the admin and the team alike).
  ref: string;
  role: StartupViewerRole;
  // Where the dashboard's sections live: "/startup/<slug>" for the team, "/admin/startups/<id>" for the admin.
  basePath: string;
  // The address of a section ("" = overview) in this dashboard.
  sectionLink: (section: string) => string;
  refresh: () => void;
  setStartup: (startup: StartupView) => void;
};

export const StartupContext = createContext<StartupContextValue | null>(null);

export function useStartup() {
  const value = useContext(StartupContext);
  if (!value) throw new Error("useStartup must be used inside a startup dashboard");
  return value;
}

// What each kind of viewer may do (the API enforces the same rules).
export const can = (role: StartupViewerRole) => ({
  isTeam: role === "founder" || role === "cofounder" || role === "member",
  editProfile: role === "founder" || role === "cofounder" || role === "admin",
  manageTeam: role === "founder" || role === "admin",
  writeUpdates: role === "founder" || role === "cofounder" || role === "member",
  editMilestones: role !== "mentor",
  seeBudget: role !== "mentor",
  seeMessages: role !== "mentor",
  seeConnect: role !== "mentor",
  requestMentors: role === "founder" || role === "cofounder",
  isAdmin: role === "admin",
});
