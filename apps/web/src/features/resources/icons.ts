import { FileText, GraduationCap, Landmark, LayoutTemplate, Link2, Wrench, type LucideIcon } from "lucide-react";

// An icon per resource category.
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Government Schemes & Grants": Landmark,
  "Guides & Documents": FileText,
  "Makerspace Resources": Wrench,
  Templates: LayoutTemplate,
  "Learning Resources": GraduationCap,
  "Important Links": Link2,
};
