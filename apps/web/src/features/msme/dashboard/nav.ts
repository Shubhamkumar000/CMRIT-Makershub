import type { BusinessView } from "@makershub/shared";
import { Building2, CalendarClock, LayoutDashboard, MessagesSquare, PackageCheck, type LucideIcon } from "lucide-react";

// The business dashboard's sections, in menu order.
export type Section = { path: string; label: string; icon: LucideIcon; badge?: (b: BusinessView) => number | null };
export const BUSINESS_SECTIONS: Section[] = [
  { path: "", label: "Overview", icon: LayoutDashboard },
  { path: "requests", label: "Support requests", icon: PackageCheck },
  { path: "meetings", label: "Meetings", icon: CalendarClock },
  { path: "messages", label: "Incubation centre", icon: MessagesSquare, badge: (b) => b.unreadMessages || null },
  { path: "profile", label: "Business details", icon: Building2 },
];
