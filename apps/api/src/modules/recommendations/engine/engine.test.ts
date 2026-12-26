import { describe, expect, it } from "vitest";
import { addWorkingHours, workingHoursBetween } from "./clock.js";
import { decide, proceedBlockedBy } from "./decide.js";
import { LogNormal, readiness, remainingQuantile } from "./distribution.js";
import { learnLogNormal } from "./estimator.js";

const settings = { closedWeekdays: [0], closedDates: ["2026-12-31"] };
const at = (local: string) => new Date(`${local}+05:30`);

describe("working-hours clock", () => {
  it("counts only opening hours, skipping breaks, Sundays and holidays", () => {
    // Monday 15:30 → Tuesday 09:00: 30 min on Monday, 1 h on Tuesday.
    expect(workingHoursBetween(at("2026-12-28T15:30:00"), at("2026-12-29T09:00:00"), settings)).toBeCloseTo(1.5, 9);
    // Lunch break 12:20–13:00 is not working time.
    expect(workingHoursBetween(at("2026-12-28T12:00:00"), at("2026-12-28T13:30:00"), settings)).toBeCloseTo(50 / 60, 9);
    // Saturday 15:00 → Monday 09:00: Sunday closed.
    expect(workingHoursBetween(at("2026-12-26T15:00:00"), at("2026-12-28T09:00:00"), settings)).toBeCloseTo(2, 9);
    // Wednesday → Friday with Thursday a holiday.
    expect(workingHoursBetween(at("2026-12-30T15:00:00"), at("2027-01-01T09:00:00"), settings)).toBeCloseTo(2, 9);
    expect(workingHoursBetween(at("2026-12-28T10:00:00"), at("2026-12-28T09:00:00"), settings)).toBe(0);
  });

  it("finds when a number of working hours has passed", () => {
    expect(addWorkingHours(at("2026-12-28T15:30:00"), 1.5, settings).toISOString()).toBe(
      at("2026-12-29T09:00:00").toISOString(),
    );
  });
});

describe("readiness", () => {
  const dist = new LogNormal(Math.log(2), 0.9);
  it("is the chance the repair is done within the time left, given the time already spent (eq. 1, 8)", () => {
    expect(readiness(dist, 2).probability).toBeCloseTo(0.5, 9);
    // After 2 hours without a fix, 2 more hours is less likely to be enough than it was at the start.
    const later = readiness(dist, 2, 2).probability;
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThan(readiness(dist, 4).probability);
    expect(readiness(dist, 0).probability).toBe(0);
    expect(remainingQuantile(dist, 0.5)).toBeCloseTo(2, 9);
  });
});

describe("learning repair times from the MakerSpace's tickets", () => {
  const prior = { typicalHours: 2, spread: 0.9 };
  it("starts from the starting guess", () => {
    const fit = learnLogNormal(prior, []);
    expect(Math.exp(fit.mu)).toBeCloseTo(2, 9);
    expect(fit.sigma).toBe(0.9);
  });

  it("moves towards what the resolved tickets show, more with more tickets", () => {
    const few = learnLogNormal(
      prior,
      [6, 7, 8].map((hours) => ({ hours, resolved: true })),
    );
    const many = learnLogNormal(
      prior,
      Array.from({ length: 40 }, (_, i) => ({ hours: 6 + (i % 3), resolved: true })),
    );
    expect(Math.exp(few.mu)).toBeGreaterThan(2);
    expect(Math.exp(many.mu)).toBeGreaterThan(Math.exp(few.mu));
    // 40 tickets around 7 h outweigh the starting guess (worth 4 tickets): (4·ln 2 + 40·ln 7) / 44 ≈ ln 6.2.
    expect(Math.exp(many.mu)).toBeGreaterThan(5.8);
    expect(Math.exp(many.mu)).toBeLessThan(7);
  });

  it("uses tickets still open as 'at least this long' instead of ignoring them", () => {
    const resolved = [1, 1.5, 2, 2.5].map((hours) => ({ hours, resolved: true }));
    const ignoringOpen = learnLogNormal(prior, resolved);
    const withOpen = learnLogNormal(prior, [
      ...resolved,
      { hours: 12, resolved: false },
      { hours: 15, resolved: false },
    ]);
    expect(withOpen.open).toBe(2);
    expect(Math.exp(withOpen.mu)).toBeGreaterThan(Math.exp(ignoringOpen.mu));
  });
});

describe("decision rules", () => {
  const base = {
    probabilityReady: 0.3,
    resolved: false,
    hoursUntilStart: 3,
    importance: 2,
    attendees: 40,
    needs: ["PROJECTOR" as const],
    fault: { type: "PROJECTOR" as const, severity: "unusable" as const },
    faultFloor: 1,
    candidates: [{ id: "b", name: "Room B", seats: 50, floor: 1 }],
    rejected: [],
  };

  it("never offers carrying on with power faults, unusable faults or broken equipment the booking needs", () => {
    expect(proceedBlockedBy({ type: "POWER", severity: "minor" }, [])).toMatch(/power/);
    expect(proceedBlockedBy({ type: "LIGHTING", severity: "unusable" }, [])).toMatch(/can't be used/);
    expect(proceedBlockedBy({ type: "PROJECTOR", severity: "major" }, ["PROJECTOR"])).toMatch(/needs the projector/);
    expect(proceedBlockedBy({ type: "PROJECTOR", severity: "major" }, [])).toBeNull();
    expect(proceedBlockedBy({ type: "MACHINE", severity: "major" }, [])).toMatch(/too serious/);
  });

  it("moves when a repair in time is unlikely and a suitable room is free; waits when it is likely", () => {
    const unlikely = decide(base);
    expect(unlikely.recommended).toBe("move");
    expect(unlikely.recommendedTargetId).toBe("b");
    expect(unlikely.notPossible.map((n) => n.action)).toContain("proceed");
    const likely = decide({ ...base, probabilityReady: 0.97 });
    expect(likely.recommended).toBe("wait");
    // Waiting wins exactly when p is above the break-even readiness (eq. 7).
    expect(likely.breakEven!).toBeLessThan(0.97);
    expect(unlikely.breakEven!).toBeGreaterThan(0.3);
  });

  it("reschedules when nothing is free and a repair in time is unlikely", () => {
    const result = decide({ ...base, probabilityReady: 0.05, candidates: [] });
    expect(result.recommended).toBe("reschedule");
    expect(result.notPossible.map((n) => n.action)).toContain("move");
  });

  it("goes ahead with a minor fault the booking doesn't depend on", () => {
    const result = decide({
      ...base,
      importance: 1,
      attendees: 6,
      needs: [],
      fault: { type: "LIGHTING", severity: "minor" },
      probabilityReady: 0.4,
    });
    expect(result.recommended).toBe("proceed");
  });

  it("is certain once the repair is done", () => {
    const result = decide({ ...base, resolved: true });
    expect(result.recommended).toBe("wait");
    expect(result.actions[0]!.expectedCost).toBe(0);
    expect(result.breakEven).toBeNull();
  });
});
