import {
  ACCOUNT_TYPE_LABELS,
  BOOKING_STATES,
  describeBookingTime,
  makerspaceDateKey,
  PAYMENT_STATUSES,
  type BookingState,
  type BookingView,
  type PaymentStatus,
} from "@makershub/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft, ChevronRight, Download, MoreHorizontal, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { bookingsAPI, type AdminBookingsFilters } from "@/features/bookings/api";
import { downloadInvoice } from "@/features/bookings/invoice";
import { BOOKING_STATE_STYLES, PAYMENT_STYLES } from "@/features/bookings/status";
import { inventoryAPI } from "@/features/inventory/api";
import { errorMessage, formatDate, formatRupees } from "@/lib/format";

const ANY = "any";
type Dialogs = { kind: "payment" | "cancel"; booking: BookingView } | null;

const accountLabel = (type: string | null) =>
  type && type in ACCOUNT_TYPE_LABELS ? ACCOUNT_TYPE_LABELS[type as keyof typeof ACCOUNT_TYPE_LABELS] : "—";

function PaymentDialog({ booking, onClose }: { booking: BookingView; onClose: () => void }) {
  const queryClient = useQueryClient();
  const cancelled = booking.state === "cancelled";
  // A cancelled booking can only be left unpaid or marked refunded.
  const choices = PAYMENT_STATUSES.filter((s) => !cancelled || s !== "paid");
  const [status, setStatus] = useState<PaymentStatus>(
    cancelled
      ? booking.paymentStatus === "paid"
        ? "refunded"
        : booking.paymentStatus
      : booking.paymentStatus === "pending"
        ? "paid"
        : booking.paymentStatus,
  );
  const [reference, setReference] = useState(booking.paymentReference);
  const save = useMutation({
    mutationFn: () => bookingsAPI.updatePayment(booking.id, { paymentStatus: status, paymentReference: reference }),
    onSuccess: () => {
      toast({ title: "Payment recorded" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
      onClose();
    },
    onError: (error) => toast({ title: "Could not save", description: errorMessage(error), variant: "destructive" }),
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Record payment</DialogTitle>
        <DialogDescription>
          {booking.invoiceNumber} · {booking.customer.name} · {formatRupees(booking.price.total)}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div>
          <Label>Status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as PaymentStatus)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((s) => (
                <SelectItem key={s} value={s}>
                  {PAYMENT_STYLES[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="ref">Receipt number from accounts (optional)</Label>
          <Input
            id="ref"
            className="mt-1.5"
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function CancelDialog({ booking, onClose }: { booking: BookingView; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const cancel = useMutation({
    mutationFn: () => bookingsAPI.cancel(booking.id, reason || undefined),
    onSuccess: () => {
      toast({ title: "Booking cancelled", description: `${booking.customer.name} has been notified.` });
      void queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
      onClose();
    },
    onError: (error) => toast({ title: "Could not cancel", description: errorMessage(error), variant: "destructive" }),
  });
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Cancel this booking?</DialogTitle>
        <DialogDescription>
          {booking.item.name}
          {booking.date ? `, ${describeBookingTime(booking.date, booking.slots)}` : ""} for {booking.customer.name}.
          They will get a notification with your reason.
        </DialogDescription>
      </DialogHeader>
      <Textarea
        placeholder="Reason (shown to the member), e.g. machine under maintenance"
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Keep booking
        </Button>
        <Button variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
          {cancel.isPending ? "Cancelling..." : "Cancel booking"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

// The actions for one booking (the same menu in the table and in the phone cards).
function BookingActions({ booking, onDialog }: { booking: BookingView; onDialog: (d: Dialogs) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Actions">
          <MoreHorizontal size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => downloadInvoice(booking)}>
          <Download size={14} className="mr-2" /> Invoice
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDialog({ kind: "payment", booking })}>Record payment</DropdownMenuItem>
        {(booking.state === "upcoming" || booking.state === "in-progress") && (
          <DropdownMenuItem className="text-destructive" onClick={() => onDialog({ kind: "cancel", booking })}>
            Cancel booking
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function AdminBookingsPage() {
  const today = makerspaceDateKey(new Date());
  // Links from elsewhere (a ticket's impact, a closed day) open the list already filtered.
  const [params] = useSearchParams();
  const initialState = params.get("state");
  const [state, setState] = useState<BookingState | typeof ANY>(
    initialState === ANY || (BOOKING_STATES as readonly string[]).includes(initialState ?? "")
      ? (initialState as BookingState | typeof ANY)
      : "upcoming",
  );
  const [payment, setPayment] = useState<PaymentStatus | typeof ANY>(ANY);
  const [itemId, setItemId] = useState(params.get("item") ?? ANY);
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const q = useDebouncedValue(search.trim(), 300);

  const filters: AdminBookingsFilters = {
    state: state === ANY ? undefined : state,
    paymentStatus: payment === ANY ? undefined : payment,
    itemId: itemId === ANY ? undefined : itemId,
    from: from || undefined,
    to: to || undefined,
    q: q || undefined,
    page,
  };
  const bookings = useQuery({
    queryKey: ["admin", "bookings", filters],
    queryFn: () => bookingsAPI.listAll(filters),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const items = useQuery({
    queryKey: ["inventory", "admin", "bookable"],
    queryFn: () => inventoryAPI.list({ bookable: true, includeArchived: true }),
  });

  const reset =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };
  const data = bookings.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <CalendarClock /> Bookings
          </h1>
          <p className="text-sm text-muted-foreground">
            Confirmed automatically when a slot is free. Payment is made at the accounts section.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFrom(today);
              setTo(today);
              setState(ANY);
              setPage(1);
            }}
          >
            Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFrom("");
              setTo("");
              setState("upcoming");
              setPage(1);
            }}
          >
            All upcoming
          </Button>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-3 lg:grid-cols-5">
        <div className="relative md:col-span-3 lg:col-span-2">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Name, email, phone, invoice, item"
            value={search}
            onChange={(e) => reset(setSearch)(e.target.value)}
            aria-label="Search bookings"
          />
        </div>
        <Select value={state} onValueChange={reset((v: string) => setState(v as BookingState))}>
          <SelectTrigger aria-label="State">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any state</SelectItem>
            {BOOKING_STATES.map((s) => (
              <SelectItem key={s} value={s}>
                {BOOKING_STATE_STYLES[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={payment} onValueChange={reset((v: string) => setPayment(v as PaymentStatus))}>
          <SelectTrigger aria-label="Payment">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any payment</SelectItem>
            {PAYMENT_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {PAYMENT_STYLES[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={itemId} onValueChange={reset(setItemId)}>
          <SelectTrigger aria-label="Item">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All items</SelectItem>
            {items.data?.items.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground md:col-span-3 lg:col-span-5">
          <span>From</span>
          <Input
            type="date"
            className="w-44"
            value={from}
            onChange={(e) => reset(setFrom)(e.target.value)}
            aria-label="From date"
          />
          <span>to</span>
          <Input
            type="date"
            className="w-44"
            value={to}
            onChange={(e) => reset(setTo)(e.target.value)}
            aria-label="To date"
          />
          {(from || to) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              Clear dates
            </Button>
          )}
        </div>
      </div>

      {/* Phones: one card per booking, with every detail and the actions in reach. */}
      <div className="space-y-2 md:hidden">
        {bookings.isLoading ? (
          <p className="py-10 text-center text-muted-foreground">Loading...</p>
        ) : !data || data.bookings.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card py-10 text-center text-muted-foreground">
            No bookings match.
          </p>
        ) : (
          data.bookings.map((booking) => (
            <div key={booking.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{booking.item.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {booking.date
                      ? describeBookingTime(booking.date, booking.slots)
                      : `Booked ${formatDate(booking.createdAt)}`}
                  </p>
                </div>
                <BookingActions booking={booking} onDialog={setDialog} />
              </div>
              <p className="mt-1 text-sm">
                {booking.customer.name}{" "}
                <span className="text-muted-foreground">· {booking.customer.phone || booking.customer.email}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                <span className="font-semibold">{formatRupees(booking.price.total)}</span>
                <Badge variant="outline" className={PAYMENT_STYLES[booking.paymentStatus].className}>
                  {PAYMENT_STYLES[booking.paymentStatus].label}
                </Badge>
                <Badge variant="outline" className={BOOKING_STATE_STYLES[booking.state].className}>
                  {BOOKING_STATE_STYLES[booking.state].label}
                </Badge>
                <span className="text-xs text-muted-foreground">{booking.invoiceNumber}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Member</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead>State</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {bookings.isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  Loading...
                </TableCell>
              </TableRow>
            ) : !data || data.bookings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  No bookings match.
                </TableCell>
              </TableRow>
            ) : (
              data.bookings.map((booking) => (
                <TableRow key={booking.id}>
                  <TableCell className="whitespace-nowrap text-sm">
                    {booking.date
                      ? describeBookingTime(booking.date, booking.slots)
                      : `Booked ${formatDate(booking.createdAt)}`}
                    <div className="text-xs text-muted-foreground">{booking.invoiceNumber}</div>
                  </TableCell>
                  <TableCell className="text-sm">{booking.item.name}</TableCell>
                  <TableCell className="text-sm">
                    <div className="font-medium">{booking.customer.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {accountLabel(booking.customer.accountType)} · {booking.customer.phone || booking.customer.email}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right text-sm">
                    {formatRupees(booking.price.total)}
                    {booking.price.offerApplied && (
                      <div className="text-xs text-green-700">{booking.price.discountPercent}% offer</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={PAYMENT_STYLES[booking.paymentStatus].className}>
                      {PAYMENT_STYLES[booking.paymentStatus].label}
                    </Badge>
                    {booking.paymentReference && (
                      <div className="mt-1 text-xs text-muted-foreground">{booking.paymentReference}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={BOOKING_STATE_STYLES[booking.state].className}>
                      {BOOKING_STATE_STYLES[booking.state].label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <BookingActions booking={booking} onDialog={setDialog} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {data && data.total > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {data.total} booking{data.total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog?.kind === "payment" && <PaymentDialog booking={dialog.booking} onClose={() => setDialog(null)} />}
        {dialog?.kind === "cancel" && <CancelDialog booking={dialog.booking} onClose={() => setDialog(null)} />}
      </Dialog>
    </div>
  );
}
