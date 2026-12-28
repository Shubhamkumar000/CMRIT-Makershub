import {
  bookableDateKeys,
  bookingWindowError,
  closedReason,
  DAILY_SLOTS,
  describeBookingTime,
  formatDateKey,
  isOfferEligible,
  makerspaceInstant,
  priceBooking,
  resolveSlotSelection,
  BOOKING_PURPOSE_LABELS,
  BOOKING_PURPOSES,
  FAULT_TYPE_INFO,
  type BookingPurpose,
  type BookingView,
  type RoomEquipmentType,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgePercent,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  MapPin,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { inventoryAPI } from "@/features/inventory/api";
import { settingsAPI } from "@/features/settings/api";
import { errorMessage, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bookingsAPI } from "../api";
import { SlotGrid } from "../components/SlotGrid";
import { downloadInvoice } from "../invoice";
import { toggleSlot } from "../selection";

// True when at least one slot of the date can still be booked (not started, within 7 days).
const hasSlotLeft = (dateKey: string, now: Date) =>
  DAILY_SLOTS.some((slot) => bookingWindowError(makerspaceInstant(dateKey, slot.start), now) === null);

function Confirmation({ booking }: { booking: BookingView }) {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
      <CheckCircle2 size={48} className="mx-auto text-green-600" />
      <h2 className="mt-4 text-2xl font-bold text-foreground">Booking confirmed</h2>
      <p className="mt-1 text-muted-foreground">Invoice {booking.invoiceNumber}</p>
      {booking.openIssue && (
        <p className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          Heads-up: there's an open issue here ({booking.openIssue.title}). The MakerSpace team knows and will let you
          know if anything changes.
        </p>
      )}
      <dl className="mt-6 space-y-2 rounded-xl bg-muted/50 p-4 text-left text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">What</dt>
          <dd className="font-medium text-foreground">{booking.item.name}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">When</dt>
          <dd className="text-right font-medium text-foreground">
            {describeBookingTime(booking.date!, booking.slots)}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">To pay</dt>
          <dd className="font-bold text-foreground">{formatRupees(booking.price.total)}</dd>
        </div>
      </dl>
      <p className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-900">
        <Info size={16} className="mt-0.5 shrink-0" />
        Show the invoice at the CMRIT accounts section and pay there. You can cancel up to 1 hour before your slot from
        your dashboard.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button onClick={() => downloadInvoice(booking)} className="gap-2">
          <Download size={16} /> Download invoice
        </Button>
        <Button variant="outline" onClick={() => navigate("/dashboard?tab=bookings")}>
          My bookings
        </Button>
        <Button variant="ghost" onClick={() => navigate("/book")}>
          Book something else
        </Button>
      </div>
    </div>
  );
}

export default function BookItemPage() {
  const { itemId = "" } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [now] = useState(() => new Date());
  const dates = useMemo(() => bookableDateKeys(now), [now]);
  const [date, setDate] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [applyOffer, setApplyOffer] = useState(false);
  // Rooms only: what it's for, how many people, what they need (the recommendation engine uses these if the room
  // has a fault).
  const [purpose, setPurpose] = useState<BookingPurpose | "">("");
  const [attendees, setAttendees] = useState("");
  const [needs, setNeeds] = useState<RoomEquipmentType[]>([]);
  const [confirmed, setConfirmed] = useState<BookingView | null>(null);

  const item = useQuery({ queryKey: ["inventory", itemId], queryFn: () => inventoryAPI.get(itemId) });
  const settings = useQuery({ queryKey: ["settings", "booking"], queryFn: settingsAPI.booking });
  const schedule = settings.data?.settings;

  // Default to the first open date.
  useEffect(() => {
    if (!date && schedule) {
      setDate(dates.find((key) => !closedReason(key, schedule) && hasSlotLeft(key, now)) ?? dates[0]!);
    }
  }, [date, dates, schedule, now]);

  const availability = useQuery({
    queryKey: ["availability", itemId, date],
    queryFn: () => bookingsAPI.availability(itemId, date!),
    enabled: Boolean(date),
    refetchInterval: 30_000,
  });

  const book = useMutation({
    mutationFn: bookingsAPI.create,
    onSuccess: ({ booking }) => {
      setConfirmed(booking);
      downloadInvoice(booking);
      void queryClient.invalidateQueries({ queryKey: ["availability", itemId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error) => {
      toast({ title: "Could not book", description: errorMessage(error), variant: "destructive" });
      setSelected([]);
      void availability.refetch();
    },
  });

  if (confirmed) {
    return (
      <div className="min-h-screen bg-background">
        <PageHeader title="Your booking" icon={CalendarCheck} backTo="/book" />
        <main className="px-4 py-10">
          <Confirmation booking={confirmed} />
        </main>
      </div>
    );
  }

  if (item.isError) {
    return (
      <div className="min-h-screen bg-background">
        <PageHeader title="Book a slot" backTo="/book" />
        <p className="py-20 text-center text-muted-foreground">This item is not available for booking.</p>
      </div>
    );
  }

  const thing = item.data?.item;
  const discount = schedule?.cmritDiscountPercent ?? 0;
  const eligible = user ? isOfferEligible(user) : false;
  const selection = date && selected.length > 0 ? resolveSlotSelection(date, selected) : null;
  const price =
    selection?.ok && thing
      ? priceBooking({
          pricePerHour: thing.pricePerHour ?? 0,
          hours: selection.hours,
          discountPercent: discount,
          applyOffer: applyOffer && eligible,
        })
      : null;
  const day = availability.data?.availability;
  const isRoom = thing?.kind === "room";
  const people = Number(attendees);
  const roomDetailsError = !isRoom
    ? null
    : !purpose
      ? "Say what the room is for"
      : !Number.isInteger(people) || people < 1
        ? "Say how many people are coming"
        : thing?.seats && people > thing.seats
          ? `${thing.name} seats ${thing.seats}`
          : null;

  const chooseDate = (key: string) => {
    setDate(key);
    setSelected([]);
  };

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title={thing ? `Book ${thing.name}` : "Book a slot"}
        subtitle={thing ? `${thing.category}${thing.location ? ` · ${thing.location}` : ""}` : undefined}
        icon={CalendarClock}
        backTo="/book"
      />
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-3 font-semibold text-foreground">1. Pick a day</h2>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {dates.map((key) => {
                const closed = schedule ? closedReason(key, schedule) : null;
                const over = !closed && !hasSlotLeft(key, now);
                const [weekday, rest] = formatDateKey(key).split(", ");
                return (
                  <button
                    key={key}
                    disabled={Boolean(closed) || over}
                    title={closed ?? (over ? "No slots left on this day" : undefined)}
                    onClick={() => chooseDate(key)}
                    aria-pressed={date === key}
                    className={cn(
                      "min-w-[84px] shrink-0 rounded-xl border px-3 py-2 text-center transition-colors",
                      date === key
                        ? "border-primary bg-primary text-primary-foreground"
                        : closed || over
                          ? "cursor-not-allowed border-dashed border-border text-muted-foreground opacity-60"
                          : "border-border bg-background hover:border-primary/50",
                    )}
                  >
                    <span className="block text-xs font-medium uppercase">{weekday}</span>
                    <span className="block text-sm font-semibold">{rest?.replace(/ \d{4}$/, "")}</span>
                    {closed && <span className="block text-[10px]">Closed</span>}
                    {over && <span className="block text-[10px]">No slots left</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-foreground">2. Pick one or more slots in a row</h2>
              <span className="text-xs text-muted-foreground">1 hour each</span>
            </div>
            {day?.closedReason ? (
              <p className="py-8 text-center text-muted-foreground">{day.closedReason}</p>
            ) : availability.isLoading || !day ? (
              <div className="space-y-2">
                {Array.from({ length: 7 }, (_, i) => (
                  <Skeleton key={i} className="h-12 rounded-xl" />
                ))}
              </div>
            ) : (
              <SlotGrid
                slots={day.slots}
                selected={selected}
                onToggle={(start) => setSelected((s) => toggleSlot(s, start))}
              />
            )}
          </div>

          {isRoom && thing && (
            <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
              <h2 className="font-semibold text-foreground">3. About your booking</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>What is it for?</Label>
                  <Select value={purpose} onValueChange={(v) => setPurpose(v as BookingPurpose)}>
                    <SelectTrigger className="mt-1.5">
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {BOOKING_PURPOSES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {BOOKING_PURPOSE_LABELS[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="attendees">How many people?</Label>
                  <Input
                    id="attendees"
                    type="number"
                    min={1}
                    max={thing.seats ?? undefined}
                    className="mt-1.5"
                    value={attendees}
                    onChange={(e) => setAttendees(e.target.value)}
                  />
                  {thing.seats && <p className="mt-1 text-xs text-muted-foreground">Seats {thing.seats}</p>}
                </div>
              </div>
              {thing.roomEquipment.length > 0 && (
                <div>
                  <Label>Will you need any of these?</Label>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {thing.roomEquipment.map((type) => (
                      <label key={type} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={needs.includes(type)}
                          onCheckedChange={(on) => setNeeds((n) => (on ? [...n, type] : n.filter((t) => t !== type)))}
                        />
                        {FAULT_TYPE_INFO[type].label}
                      </label>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    If any of it breaks before your booking, we'll know to find you a room that has it.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <h2 className="font-semibold text-foreground">{isRoom ? "4" : "3"}. Confirm</h2>
            {!thing ? (
              <Skeleton className="h-40" />
            ) : (
              <>
                <div className="text-sm">
                  <p className="font-medium text-foreground">{thing.name}</p>
                  {thing.location && (
                    <p className="flex items-center gap-1 text-muted-foreground">
                      <MapPin size={12} /> {thing.location}
                    </p>
                  )}
                  <p className="mt-2 text-muted-foreground">
                    {selection?.ok && date ? describeBookingTime(date, selection.slots) : "No slot picked yet"}
                  </p>
                </div>

                <div className="space-y-1.5 border-t border-border pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {formatRupees(thing.pricePerHour ?? 0)} × {price?.hours ?? 0} h
                    </span>
                    <span>{formatRupees(price?.subtotal ?? 0)}</span>
                  </div>
                  {price?.offerApplied && (
                    <div className="flex justify-between text-green-700">
                      <span>CMRIT offer ({price.discountPercent}% off)</span>
                      <span>− {formatRupees(price.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
                    <span>Total</span>
                    <span>{formatRupees(price?.total ?? 0)}</span>
                  </div>
                </div>

                {eligible && discount > 0 && !!thing.pricePerHour && (
                  <div
                    className={cn(
                      "rounded-xl border p-3 text-sm",
                      applyOffer ? "border-green-300 bg-green-50" : "border-dashed border-green-400 bg-green-50/50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium text-green-800">
                        <BadgePercent size={16} /> CMRIT offer: {discount}% off
                      </span>
                      {applyOffer ? (
                        <button
                          onClick={() => setApplyOffer(false)}
                          className="flex items-center gap-1 text-xs text-green-800 hover:underline"
                        >
                          <X size={12} /> Remove
                        </button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-green-500 text-green-800"
                          onClick={() => setApplyOffer(true)}
                        >
                          Apply offer
                        </Button>
                      )}
                    </div>
                    {applyOffer && price && price.discount > 0 && (
                      <p className="mt-1 text-xs text-green-800">You save {formatRupees(price.discount)}.</p>
                    )}
                  </div>
                )}

                {user && (
                  <div className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                    Booking for <span className="font-medium text-foreground">{user.name}</span> · {user.email}
                    {user.phone ? ` · ${user.phone}` : ""}.{" "}
                    <Link to="/profile" className="text-primary hover:underline">
                      Edit profile
                    </Link>
                  </div>
                )}

                <Button
                  className="w-full gap-2"
                  size="lg"
                  disabled={!selection?.ok || book.isPending || Boolean(roomDetailsError)}
                  title={roomDetailsError ?? undefined}
                  onClick={() =>
                    date &&
                    book.mutate({
                      itemId,
                      date,
                      slots: selected,
                      applyOffer: applyOffer && eligible,
                      purpose: isRoom ? (purpose as BookingPurpose) : null,
                      attendees: isRoom ? people : null,
                      needs: isRoom ? needs : [],
                    })
                  }
                >
                  {book.isPending && <Loader2 size={16} className="animate-spin" />}
                  {book.isPending ? "Booking..." : "Confirm booking"}
                </Button>
                {selection?.ok && roomDetailsError && (
                  <p className="text-center text-xs text-amber-700">{roomDetailsError}</p>
                )}
                <p className="text-center text-xs text-muted-foreground">
                  You'll get an invoice to pay at the CMRIT accounts section.
                </p>
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
