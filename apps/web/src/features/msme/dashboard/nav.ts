import type { BusinessView } from "@makershub/shared";
import {
  AppsColor,
  BuildingStoreColor,
  CalendarPeopleColor,
  ChatMultipleColor,
  ClipboardTaskColor,
} from "@fluentui/react-icons";
import type { NavIcon } from "@/components/nav-icon";

// The business dashboard's sections, in menu order.
export type Section = { path: string; label: string; icon: NavIcon; badge?: (b: BusinessView) => number | null };
export const BUSINESS_SECTIONS: Section[] = [
  { path: "", label: "Overview", icon: AppsColor },
  { path: "requests", label: "Support requests", icon: ClipboardTaskColor },
  { path: "meetings", label: "Meetings", icon: CalendarPeopleColor },
  { path: "messages", label: "Incubation centre", icon: ChatMultipleColor, badge: (b) => b.unreadMessages || null },
  { path: "profile", label: "Business details", icon: BuildingStoreColor },
];
