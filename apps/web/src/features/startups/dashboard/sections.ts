import type { StartupView } from "@makershub/shared";
import {
  BarChart3,
  CalendarClock,
  Globe2,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { can } from "./context";

// The startup dashboard's sections, in menu order, with who sees each and its badge.
export type Section = {
  path: string;
  label: string;
  icon: LucideIcon;
  badge?: (s: StartupView) => number | string | null;
  show?: (s: StartupView) => boolean;
};

export const SECTIONS: Section[] = [
  { path: "", label: "Overview", icon: LayoutDashboard },
  {
    path: "progress",
    label: "Progress",
    icon: BarChart3,
    badge: (s) => (can(s.viewerRole).writeUpdates && s.weeklyUpdateDue ? "Due" : null),
  },
  { path: "meetings", label: "Meetings", icon: CalendarClock },
  { path: "mentors", label: "Mentors", icon: GraduationCap },
  { path: "team", label: "Team", icon: Users },
  { path: "budget", label: "Budget", icon: Wallet, show: (s) => can(s.viewerRole).seeBudget },
  {
    path: "messages",
    label: "Incubation centre",
    icon: MessagesSquare,
    show: (s) => can(s.viewerRole).seeMessages,
    badge: (s) => s.unreadMessages || null,
  },
  { path: "feed", label: "On the feed", icon: Globe2, show: (s) => s.viewerRole !== "mentor" },
  {
    path: "connect",
    label: "From the feed",
    icon: Inbox,
    show: (s) => can(s.viewerRole).seeConnect,
    badge: (s) => s.newConnectRequests || null,
  },
  { path: "settings", label: "Settings", icon: Settings, show: (s) => s.viewerRole === "founder" },
];
