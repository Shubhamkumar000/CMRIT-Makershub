import type { StartupView } from "@makershub/shared";
import {
  AppsColor,
  CalendarPeopleColor,
  ChatMultipleColor,
  DataTrendingColor,
  GlobeColor,
  MailMultipleColor,
  PeopleChatColor,
  PeopleTeamColor,
  SavingsColor,
  SettingsColor,
} from "@fluentui/react-icons";
import type { NavIcon } from "@/components/nav-icon";
import { can } from "./context";

// The startup dashboard's sections, in menu order, with who sees each and its badge.
export type Section = {
  path: string;
  label: string;
  icon: NavIcon;
  badge?: (s: StartupView) => number | string | null;
  show?: (s: StartupView) => boolean;
};

export const SECTIONS: Section[] = [
  { path: "", label: "Overview", icon: AppsColor },
  {
    path: "progress",
    label: "Progress",
    icon: DataTrendingColor,
    badge: (s) => (can(s.viewerRole).writeUpdates && s.weeklyUpdateDue ? "Due" : null),
  },
  { path: "meetings", label: "Meetings", icon: CalendarPeopleColor },
  { path: "mentors", label: "Mentors", icon: PeopleChatColor },
  { path: "team", label: "Team", icon: PeopleTeamColor },
  { path: "budget", label: "Budget", icon: SavingsColor, show: (s) => can(s.viewerRole).seeBudget },
  {
    path: "messages",
    label: "Incubation centre",
    icon: ChatMultipleColor,
    show: (s) => can(s.viewerRole).seeMessages,
    badge: (s) => s.unreadMessages || null,
  },
  { path: "feed", label: "On the feed", icon: GlobeColor, show: (s) => s.viewerRole !== "mentor" },
  {
    path: "connect",
    label: "From the feed",
    icon: MailMultipleColor,
    show: (s) => can(s.viewerRole).seeConnect,
    badge: (s) => s.newConnectRequests || null,
  },
  { path: "settings", label: "Settings", icon: SettingsColor, show: (s) => s.viewerRole === "founder" },
];
