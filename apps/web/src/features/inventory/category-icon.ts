import { Cog, Cpu, DoorOpen, Monitor, Printer, ScanLine, Wrench, type LucideIcon } from "lucide-react";

// A fitting icon for an equipment category or item name. Categories are typed by the admin, so match loosely.
const ICONS: Array<[RegExp, LucideIcon]> = [
  [/print/i, Printer],
  [/laser|cut/i, ScanLine],
  [/cnc|mill|lathe/i, Cog],
  [/electr|pcb|solder|oscillo/i, Cpu],
  [/comput|\bpc\b|workstation|design/i, Monitor],
  [/room|space|hall/i, DoorOpen],
];

export const categoryIcon = (...texts: string[]): LucideIcon => {
  const text = texts.join(" ");
  return ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? Wrench;
};
