import type { BookingState, PaymentStatus } from "@makershub/shared";

export const BOOKING_STATE_STYLES: Record<BookingState, { label: string; className: string }> = {
  upcoming: { label: "Upcoming", className: "bg-blue-500/15 text-blue-700 border-blue-300" },
  "in-progress": { label: "In progress", className: "bg-amber-500/15 text-amber-700 border-amber-300" },
  completed: { label: "Completed", className: "bg-green-500/15 text-green-700 border-green-300" },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground border-border" },
};

export const PAYMENT_STYLES: Record<PaymentStatus, { label: string; className: string }> = {
  pending: { label: "Payment pending", className: "bg-yellow-500/10 text-yellow-700 border-yellow-300" },
  paid: { label: "Paid", className: "bg-green-500/10 text-green-700 border-green-300" },
  refunded: { label: "Refunded", className: "bg-muted text-muted-foreground border-border" },
};
