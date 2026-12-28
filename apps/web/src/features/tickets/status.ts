import type { TicketStatus } from "@makershub/shared";

export const TICKET_STATUS_STYLES: Record<TicketStatus, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-yellow-500/15 text-yellow-800 border-yellow-300" },
  "in-progress": { label: "In progress", className: "bg-blue-500/15 text-blue-700 border-blue-300" },
  resolved: { label: "Resolved", className: "bg-green-500/15 text-green-700 border-green-300" },
  closed: { label: "Closed", className: "bg-muted text-muted-foreground border-border" },
};

export const whereOf = (ticket: { item: { name: string; location: string } | null; location: string }) =>
  [ticket.item?.name, ticket.location || ticket.item?.location].filter(Boolean).join(" · ");

// Set by the recommendation engine from the bookings a fault puts at risk; only the pressing ones are shown.
export const PRIORITY_STYLES: Partial<Record<string, { label: string; className: string }>> = {
  urgent: { label: "Urgent", className: "border-rose-300 bg-rose-50 text-rose-800" },
  high: { label: "High", className: "border-amber-300 bg-amber-50 text-amber-800" },
};
