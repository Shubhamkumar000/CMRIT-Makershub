import { BOOKING_RULES, formatTime12h, type SlotAvailability } from "@makershub/shared";
import { Coffee } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";

const isBreakAfter = (slot: SlotAvailability) => BOOKING_RULES.breaks.find((b) => b.start === slot.end);

function slotStatus(slot: SlotAvailability) {
  if (slot.reservedFor) return { label: `Reserved: ${slot.reservedFor}`, selectable: false };
  if (slot.mineElsewhere) return { label: `You've booked ${slot.mineElsewhere}`, selectable: false };
  if (slot.mine) return { label: "Your booking", selectable: false };
  if (!slot.open) return { label: "Not available", selectable: false };
  if (slot.free === 0) return { label: "Fully booked", selectable: false };
  return { label: `${slot.free} of ${slot.capacity} free`, selectable: true };
}

// The day's slots, with the breaks shown between them.
export function SlotGrid({
  slots,
  selected,
  onToggle,
}: {
  slots: SlotAvailability[];
  selected: string[];
  onToggle: (start: string) => void;
}) {
  return (
    <div className="space-y-2" role="group" aria-label="Time slots">
      {slots.map((slot) => {
        const status = slotStatus(slot);
        const isSelected = selected.includes(slot.start);
        const pause = isBreakAfter(slot);
        return (
          <Fragment key={slot.start}>
            <button
              type="button"
              disabled={!status.selectable}
              aria-pressed={isSelected}
              onClick={() => onToggle(slot.start)}
              className={cn(
                "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : status.selectable
                    ? "border-border bg-card hover:border-primary/50 hover:bg-primary/5"
                    : "cursor-not-allowed border-dashed border-border bg-muted/40 text-muted-foreground",
              )}
            >
              <span className="font-semibold">
                {formatTime12h(slot.start)} – {formatTime12h(slot.end)}
              </span>
              <span className={cn("text-sm", isSelected ? "opacity-90" : slot.mine ? "font-medium text-primary" : "")}>
                {isSelected ? "Selected" : status.label}
              </span>
            </button>
            {pause && (
              <p className="flex items-center justify-center gap-2 py-1 text-xs text-muted-foreground">
                <Coffee size={12} /> Break {formatTime12h(pause.start)} – {formatTime12h(pause.end)}
              </p>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
