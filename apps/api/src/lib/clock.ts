// The current time. Rules that depend on time (booking windows, cancellation cut-offs, ticket auto-close) read it
// from here, so tests can move time without fake timers (which would also stop the database driver's timers).
let override: (() => Date) | null = null;

export const now = (): Date => (override ? override() : new Date());

// Tests only: pin "now" to an instant, or pass null to go back to the real clock.
export function setClockForTests(instant: Date | null) {
  override = instant ? () => new Date(instant) : null;
}
