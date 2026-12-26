import {
  bookingSettingsSchema,
  formatDateKey,
  makerspaceDateKey,
  priceBooking,
  WEEKDAY_NAMES,
  type BookingOnClosedDay,
  type BookingSettings,
} from "@makershub/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgePercent, CalendarOff, Plus, Settings, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";
import { RepairEstimates } from "@/features/recommendations/components/RepairEstimates";
import { settingsAPI } from "@/features/settings/api";
import { errorMessage, formatRupees } from "@/lib/format";

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const current = useQuery({ queryKey: ["settings", "booking"], queryFn: settingsAPI.booking });
  const [form, setForm] = useState<BookingSettings | null>(null);
  const [discountText, setDiscountText] = useState("");
  const [newDate, setNewDate] = useState("");
  const [affected, setAffected] = useState<BookingOnClosedDay[]>([]);

  useEffect(() => {
    if (current.data && !form) {
      setForm(current.data.settings);
      setDiscountText(String(current.data.settings.cmritDiscountPercent));
    }
  }, [current.data, form]);

  const save = useMutation({
    mutationFn: settingsAPI.updateBooking,
    onSuccess: (data) => {
      queryClient.setQueryData(["settings", "booking"], { settings: data.settings });
      setForm(data.settings);
      setAffected(data.affectedBookings);
      toast({ title: "Settings saved", description: "Booking pages use them straight away." });
    },
    onError: (error) => toast({ title: "Could not save", description: errorMessage(error), variant: "destructive" }),
  });

  if (!form) return <Skeleton className="h-96 rounded-2xl" />;

  const candidate = { ...form, cmritDiscountPercent: Number(discountText) };
  const parsed = bookingSettingsSchema.safeParse(candidate);
  const discountError = parsed.success
    ? null
    : parsed.error.issues.find((i) => i.path[0] === "cmritDiscountPercent")?.message;
  const example = priceBooking({
    pricePerHour: 150,
    hours: 1,
    discountPercent: parsed.success ? candidate.cmritDiscountPercent : 0,
    applyOffer: true,
  });

  const toggleWeekday = (day: number, closed: boolean) =>
    setForm({
      ...form,
      closedWeekdays: closed ? [...form.closedWeekdays, day].sort() : form.closedWeekdays.filter((d) => d !== day),
    });
  const addDate = () => {
    if (!newDate || form.closedDates.includes(newDate)) return;
    setForm({ ...form, closedDates: [...form.closedDates, newDate].sort() });
    setNewDate("");
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Settings /> Booking settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Opening hours are 8 AM – 4 PM with breaks 10:00–10:20 and 12:20–1:00.
        </p>
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold text-foreground">
          <BadgePercent size={18} /> CMRIT offer
        </h2>
        <p className="text-sm text-muted-foreground">
          Discount on the price for CMRIT students and faculty who press “Apply offer” when booking. 0 turns the offer
          off.
        </p>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            max={100}
            className="w-28"
            value={discountText}
            onChange={(e) => setDiscountText(e.target.value)}
            aria-label="Discount percent"
            aria-invalid={Boolean(discountError)}
          />
          <span className="text-muted-foreground">% off</span>
        </div>
        {discountError ? (
          <p className="text-sm text-destructive">{discountError}</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Example: a {formatRupees(150)}/hour slot costs {formatRupees(example.total)} with the offer.
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold text-foreground">
          <CalendarOff size={18} /> Closed days
        </h2>
        <div>
          <Label>Closed every week</Label>
          <div className="mt-2 flex flex-wrap gap-4">
            {WEEKDAY_NAMES.map((name, day) => (
              <label key={name} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.closedWeekdays.includes(day)}
                  onCheckedChange={(v) => toggleWeekday(day, v === true)}
                />
                {name}
              </label>
            ))}
          </div>
        </div>
        <div>
          <Label htmlFor="holiday">Holidays</Label>
          <div className="mt-2 flex gap-2">
            <Input
              id="holiday"
              type="date"
              className="w-48"
              min={makerspaceDateKey(new Date())}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
            <Button variant="outline" className="gap-1.5" disabled={!newDate} onClick={addDate}>
              <Plus size={14} /> Add
            </Button>
          </div>
          {form.closedDates.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {form.closedDates.map((date) => (
                <li
                  key={date}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-muted/50 py-1 pl-3 pr-1.5 text-sm"
                >
                  {formatDateKey(date)}
                  <button
                    onClick={() => setForm({ ...form, closedDates: form.closedDates.filter((d) => d !== date) })}
                    className="rounded-full p-0.5 hover:bg-background"
                    aria-label={`Remove ${formatDateKey(date)}`}
                  >
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No holidays added.</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Changes apply when you press Save settings. Bookings already made on a day you close are kept, and you'll
            see them here to cancel if needed.
          </p>
          {affected.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">
                {affected.length === 1
                  ? "1 booking is on a day you just closed."
                  : `${affected.length} bookings are on days you just closed.`}{" "}
                Open each one to cancel it; the member is notified with your reason.
              </p>
              <ul className="mt-2 space-y-1">
                {affected.map((b) => (
                  <li key={b.id}>
                    <Link
                      className="text-primary hover:underline"
                      to={`/admin/bookings?q=${encodeURIComponent(b.invoiceNumber)}&state=any`}
                    >
                      {formatDateKey(b.date)} · {b.itemName} · {b.customerName} ({b.invoiceNumber})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <Button disabled={!parsed.success || save.isPending} onClick={() => parsed.success && save.mutate(parsed.data)}>
          {save.isPending ? "Saving..." : "Save settings"}
        </Button>
        {current.data && JSON.stringify(candidate) !== JSON.stringify(current.data.settings) && (
          <span className="text-sm font-medium text-amber-700">You have unsaved changes</span>
        )}
      </div>
      <RepairEstimates />
    </div>
  );
}
