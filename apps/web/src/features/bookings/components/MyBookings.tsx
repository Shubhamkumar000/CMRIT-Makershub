import { describeBookingTime, type BookingView } from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Download, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { errorMessage, formatDate, formatRupees } from "@/lib/format";
import { bookingsAPI } from "../api";
import { downloadInvoice } from "../invoice";
import { BOOKING_STATE_STYLES, PAYMENT_STYLES } from "../status";

function BookingCard({ booking, onCancel }: { booking: BookingView; onCancel: () => void }) {
  const state = BOOKING_STATE_STYLES[booking.state];
  const payment = PAYMENT_STYLES[booking.paymentStatus];
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-foreground">{booking.item.name}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {booking.date
              ? describeBookingTime(booking.date, booking.slots)
              : `Booked on ${formatDate(booking.createdAt)}`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {booking.invoiceNumber} · {formatRupees(booking.price.total)}
            {booking.price.offerApplied ? ` (CMRIT offer ${booking.price.discountPercent}% off)` : ""}
          </p>
          {booking.moves.length > 0 && (
            <p className="mt-1 text-xs text-sky-800">
              Moved by the MakerSpace team from {booking.moves[booking.moves.length - 1]!.fromName}
              {booking.moves[booking.moves.length - 1]!.reason
                ? ` (${booking.moves[booking.moves.length - 1]!.reason})`
                : ""}
              .
            </p>
          )}
          {booking.openIssue && (
            <p className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">
              Heads-up: open issue here ({booking.openIssue.title}). The team knows and will tell you if anything
              changes.
            </p>
          )}
          {booking.cancellation && (
            <p className="mt-1 text-xs text-muted-foreground">
              Cancelled by {booking.cancellation.by === "admin" ? "the MakerSpace team" : "you"}
              {booking.cancellation.reason ? `: ${booking.cancellation.reason}` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className={state.className}>
            {state.label}
          </Badge>
          {booking.status !== "cancelled" && (
            <Badge variant="outline" className={payment.className}>
              {payment.label}
            </Badge>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => downloadInvoice(booking)}>
          <Download size={14} /> Invoice
        </Button>
        {booking.canCancel && (
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={onCancel}>
            Cancel booking
          </Button>
        )}
        {booking.state === "upcoming" && !booking.canCancel && !booking.legacy && (
          <span className="self-center text-xs text-muted-foreground">
            Less than 1 hour to go: contact the MakerSpace team to cancel.
          </span>
        )}
      </div>
    </div>
  );
}

export function MyBookings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState<BookingView | null>(null);
  const bookings = useQuery({ queryKey: ["bookings", "mine"], queryFn: bookingsAPI.mine });
  const cancel = useMutation({
    mutationFn: (id: string) => bookingsAPI.cancel(id),
    onSuccess: () => {
      toast({ title: "Booking cancelled", description: "The slot is free for others now." });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error) => toast({ title: "Could not cancel", description: errorMessage(error), variant: "destructive" }),
    onSettled: () => setCancelling(null),
  });

  if (bookings.isLoading)
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  const list = bookings.data?.bookings ?? [];
  const current = list.filter((b) => b.state === "upcoming" || b.state === "in-progress").reverse();
  const past = list.filter((b) => b.state === "completed" || b.state === "cancelled");

  if (list.length === 0) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <Calendar size={48} className="mx-auto mb-4 opacity-30" />
        <p className="text-lg font-medium">No bookings yet</p>
        <Button className="mt-4 gap-1.5" onClick={() => navigate("/book")}>
          <Plus size={16} /> Book a slot
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-foreground">Upcoming</h2>
          <Button size="sm" className="gap-1.5" onClick={() => navigate("/book")}>
            <Plus size={14} /> New booking
          </Button>
        </div>
        {current.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing coming up.</p>
        ) : (
          current.map((b) => <BookingCard key={b.id} booking={b} onCancel={() => setCancelling(b)} />)
        )}
      </section>
      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold text-foreground">Past and cancelled</h2>
          {past.map((b) => (
            <BookingCard key={b.id} booking={b} onCancel={() => setCancelling(b)} />
          ))}
        </section>
      )}

      <AlertDialog open={Boolean(cancelling)} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelling?.item.name}
              {cancelling?.date ? `, ${describeBookingTime(cancelling.date, cancelling.slots)}` : ""}. The slot will be
              offered to others straight away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={cancel.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (cancelling) cancel.mutate(cancelling.id);
              }}
            >
              {cancel.isPending ? "Cancelling..." : "Cancel booking"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
