import {
  FAULT_TYPE_INFO,
  formatTime12h,
  makerspaceTime,
  type FaultType,
  type RecommendationAction,
  type ScoredAction,
} from "@makershub/shared";

// The explanation the admin reads, from fixed templates filled with computed values (paper Sec. III: readiness,
// slack, the best options and the break-even readiness). No model writes text.

const pct = (p: number) => `${Math.round(p * 100)}%`;

export function hoursText(hours: number): string {
  if (hours < 1) return `${Math.max(5, Math.round((hours * 60) / 5) * 5)} minutes`;
  if (hours < 10) {
    const rounded = Math.round(hours * 2) / 2;
    return `${rounded} hour${rounded === 1 ? "" : "s"}`;
  }
  return `${Math.round(hours)} hours`;
}

export type ExplainInput = {
  faultType: FaultType;
  itemName: string;
  subjectTitle: string;
  startsAt: Date;
  probabilityReady: number;
  workingHoursLeft: number;
  typicalRemaining: number;
  resolved: boolean;
  recommended: RecommendationAction;
  top: ScoredAction;
  runnerUp: ScoredAction | null;
  breakEven: number | null;
  noRoom: boolean;
};

export function explain(e: ExplainInput): string {
  if (e.resolved) return "The repair is done, so nothing needs to change.";
  const info = FAULT_TYPE_INFO[e.faultType];
  // "Projector A" for equipment; "the lights problem in Seminar Room A" for a problem with the space.
  const what = info.scope === "equipment" ? e.itemName : `the ${info.label.toLowerCase()} problem in ${e.itemName}`;
  const when = formatTime12h(makerspaceTime(e.startsAt));
  const chance =
    e.workingHoursLeft <= 0
      ? `There is no working time left before the ${e.subjectTitle.toLowerCase()} at ${when}, so ${what} can't be fixed in time.`
      : `There's a ${pct(e.probabilityReady)} chance ${what} is fixed before the ${e.subjectTitle.toLowerCase()} at ${when} (${hoursText(e.workingHoursLeft)} of working time left; repairs like this usually need about ${hoursText(e.typicalRemaining)} more).`;
  const threshold =
    e.breakEven !== null && e.breakEven > 0 && e.breakEven < 1
      ? ` Waiting is the better choice only while that chance is above ${pct(e.breakEven)}.`
      : "";
  switch (e.recommended) {
    case "wait":
      return `${chance} Waiting for the repair is the best choice.${threshold} The recommendation updates if the repair takes longer.`;
    case "move":
      return `${chance} Moving to ${e.top.target?.name ?? "another option"} is the safer choice.${threshold}`;
    case "reschedule":
      return `${chance} ${e.noRoom ? "Nothing suitable is free, " : "Moving isn't a good fit, "}so asking for a new time is the safest choice.${threshold}`;
    case "proceed":
      return `${chance} The fault doesn't stop this booking, so going ahead as planned costs less than moving or rescheduling.${threshold}`;
  }
}
