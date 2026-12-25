import { DAILY_SLOTS } from "@makershub/shared";

const ORDER = DAILY_SLOTS.map((slot) => slot.start);

// What clicking a slot does to the selection, which is always one unbroken run of slots:
// - next to the run: extends it;
// - the first or last slot of the run: removes it;
// - anywhere else (or the middle of the run): starts a new selection with just that slot.
export function toggleSlot(selected: readonly string[], slot: string): string[] {
  const index = ORDER.indexOf(slot);
  if (index === -1) return [...selected];
  if (selected.length === 0) return [slot];

  const indexes = selected.map((start) => ORDER.indexOf(start)).sort((a, b) => a - b);
  const first = indexes[0]!;
  const last = indexes[indexes.length - 1]!;

  if (index >= first && index <= last) {
    if (index === first) return ORDER.slice(first + 1, last + 1);
    if (index === last) return ORDER.slice(first, last);
    return [slot];
  }
  if (index === first - 1 || index === last + 1) {
    return ORDER.slice(Math.min(first, index), Math.max(last, index) + 1);
  }
  return [slot];
}
