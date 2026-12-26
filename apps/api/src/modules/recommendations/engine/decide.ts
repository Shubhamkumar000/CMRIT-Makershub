import {
  COST_WEIGHTS,
  FAULT_TYPE_INFO,
  severityRank,
  type FaultType,
  type RecommendationAction,
  type RejectedOption,
  type ScoredAction,
  type Severity,
} from "@makershub/shared";

// The decision layer (paper Sec. IV-B): expected cost of each feasible action, the cheapest one recommended, and the
// break-even readiness. A port of the research engine's decision/cost_model.py and action_scorer.py with the same
// weights (engine.parity.test.ts compares them). It never looks at a model: it only sees the readiness p.

const W = COST_WEIGHTS;

// --- Cost formulas (eq. 5) --------------------------------------------------------------------------------------------

export const failureCost = (importance: number, attendees: number) =>
  W.failure.base * importance * (1 + attendees / W.failure.attendeeScale);

export const rescheduleCost = (importance: number, attendees: number) =>
  W.reschedule.importanceWeight * importance + W.reschedule.attendeeWeight * attendees;

export const emergencyCost = (attendees: number) => W.emergency.base + W.emergency.attendeeWeight * attendees;

export function relocationCost(args: {
  attendees: number;
  seats: number | null;
  floorDifference: number;
  shortNotice: boolean;
}): { total: number; terms: Record<string, number> } {
  const w = W.relocation;
  // Spare capacity only means something for rooms: (seats − A) / seats. A machine has no seats.
  const spare = args.seats ? Math.max(0, args.seats - args.attendees) / args.seats : 0;
  const terms = {
    base: w.base,
    attendees: w.attendeeWeight * args.attendees,
    spare_capacity: w.spareCapacityWeight * spare,
    floor_difference: w.floorWeight * Math.abs(args.floorDifference),
    short_notice: w.shortNoticePenalty * (args.shortNotice ? 1 : 0),
  };
  return { total: Object.values(terms).reduce((a, b) => a + b, 0), terms };
}

// C_fb = q (min C_rel^sn + C_em) + (1 − q) C_fail; C_fail when no room is free.
export function fallbackCost(bestEmergencyRelocation: number | null, emergency: number, failure: number) {
  if (bestEmergencyRelocation === null) return failure;
  const q = W.emergencySuccess;
  return q * (bestEmergencyRelocation + emergency) + (1 - q) * failure;
}

// p† = 1 − min{C_res, min C_rel} / C_fb, clipped to [0, 1] (eq. 7).
export function breakEven(fallback: number, bestAlternative: number): number | null {
  if (fallback <= 0) return null;
  return Math.min(1, Math.max(0, 1 - bestAlternative / fallback));
}

// --- Scoring ----------------------------------------------------------------------------------------------------------

export type Candidate = { id: string; name: string; seats: number | null; floor: number | null };

export type DecisionInput = {
  probabilityReady: number;
  // The ticket is resolved: the room is ready (p = 1, nothing to change).
  resolved: boolean;
  // Clock hours until the booking starts (the short-notice rule is about real time).
  hoursUntilStart: number;
  importance: number;
  attendees: number;
  // Equipment the booking depends on (a machine booking depends on its machine).
  needs: readonly FaultType[];
  fault: { type: FaultType; severity: Severity };
  faultFloor: number | null;
  candidates: readonly Candidate[];
  rejected: readonly RejectedOption[];
};

export type Decision = {
  actions: ScoredAction[];
  notPossible: Array<{ action: RecommendationAction; reason: string }>;
  breakEven: number | null;
  recommended: RecommendationAction;
  recommendedTargetId: string | null;
  costs: { failure: number; fallback: number; reschedule: number; emergency: number };
};

const TIE_ORDER: Record<RecommendationAction, number> = { wait: 0, proceed: 1, move: 2, reschedule: 3 };

// Why "go ahead anyway" is not allowed, or null if it is.
export function proceedBlockedBy(fault: { type: FaultType; severity: Severity }, needs: readonly FaultType[]) {
  const info = FAULT_TYPE_INFO[fault.type];
  const rule = info.degraded;
  if (!rule.allowed) {
    return fault.type === "POWER"
      ? "Never with a power or electrical fault."
      : `Not allowed for ${info.label.toLowerCase()} faults.`;
  }
  if (fault.severity === "unusable") return "It can't be used at all.";
  if (severityRank(fault.severity) > severityRank(rule.maxSeverity)) {
    return `The fault is too serious to carry on with (${fault.severity}).`;
  }
  // A minor fault leaves the equipment working; anything worse puts it out of action.
  if (fault.severity !== "minor") {
    const lost = info.disables.filter((t) => needs.includes(t));
    if (lost.length > 0) {
      return `The booking needs the ${lost.map((t) => FAULT_TYPE_INFO[t].label.toLowerCase()).join(" and ")}.`;
    }
  }
  return null;
}

export function decide(input: DecisionInput): Decision {
  const p = input.resolved ? 1 : input.probabilityReady;
  const { importance, attendees } = input;
  const shortNotice = input.hoursUntilStart < W.shortNoticeHours;
  const cFail = failureCost(importance, attendees);
  const cEmergency = emergencyCost(attendees);
  const cReschedule = rescheduleCost(importance, attendees);

  const options = input.candidates.map((candidate) => {
    const floorDifference =
      candidate.floor !== null && input.faultFloor !== null ? Math.abs(candidate.floor - input.faultFloor) : 0;
    const planned = relocationCost({ attendees, seats: candidate.seats, floorDifference, shortNotice });
    // A move forced at the last minute always carries the short-notice penalty.
    const emergency = relocationCost({ attendees, seats: candidate.seats, floorDifference, shortNotice: true });
    return { candidate, planned, emergency };
  });
  const bestEmergency = options.reduce<(typeof options)[number] | null>(
    (best, o) =>
      !best ||
      o.emergency.total < best.emergency.total ||
      (o.emergency.total === best.emergency.total && o.candidate.id < best.candidate.id)
        ? o
        : best,
    null,
  );
  const cFallback = fallbackCost(bestEmergency ? bestEmergency.emergency.total : null, cEmergency, cFail);

  const actions: ScoredAction[] = [
    {
      action: "wait",
      target: null,
      // E[C(repair)] = (1 − p) C_fb (eq. 6)
      expectedCost: (1 - p) * cFallback,
      breakdown: {
        probability_ready: p,
        fallback_cost: cFallback,
        failure_cost: cFail,
        emergency_cost: cEmergency,
        emergency_success_probability: bestEmergency ? W.emergencySuccess : 0,
        ...(bestEmergency ? { fallback_relocation_cost: bestEmergency.emergency.total } : {}),
      },
      summary: input.resolved
        ? "The repair is done; nothing needs to change."
        : bestEmergency
          ? `If the repair isn't done in time, a last-minute move (e.g. to ${bestEmergency.candidate.name}) would still be possible.`
          : "If the repair isn't done in time, there is no free room to fall back on.",
    },
    {
      action: "reschedule",
      target: null,
      expectedCost: cReschedule,
      breakdown: {
        importance: W.reschedule.importanceWeight * importance,
        attendees: W.reschedule.attendeeWeight * attendees,
      },
      summary: "Ask for a new time. Certain, but disruptive for the people involved.",
    },
    ...options.map((o): ScoredAction => ({
      action: "move",
      target: {
        id: o.candidate.id,
        name: o.candidate.name,
        seats: o.candidate.seats,
        floor: o.candidate.floor,
      },
      expectedCost: o.planned.total,
      breakdown: o.planned.terms,
      summary: [
        o.candidate.seats ? `${o.candidate.seats} seats` : null,
        o.candidate.floor !== null && input.faultFloor !== null
          ? o.candidate.floor === input.faultFloor
            ? "same floor"
            : `${Math.abs(o.candidate.floor - input.faultFloor)} floor(s) away`
          : null,
        shortNotice ? "short notice" : null,
        "free for the whole booking",
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  ];

  const notPossible: Decision["notPossible"] = [];
  if (options.length === 0) {
    notPossible.push({
      action: "move",
      reason:
        input.rejected.length > 0
          ? "No other option is free, big enough and equipped for the whole booking."
          : "There is nothing similar to move to.",
    });
  }
  const blocked = input.resolved ? "The repair is done." : proceedBlockedBy(input.fault, input.needs);
  if (blocked) {
    notPossible.push({ action: "proceed", reason: blocked });
  } else {
    const impact = FAULT_TYPE_INFO[input.fault.type].degraded.impact;
    actions.push({
      action: "proceed",
      target: null,
      // E[C(degraded)] = (1 − p) δ_c C_fail (eq. 6)
      expectedCost: (1 - p) * impact * cFail,
      breakdown: { probability_ready: p, service_loss: impact, failure_cost: cFail },
      summary: "Carry on with the fault (the people involved are told what isn't working).",
    });
  }

  // Costs equal to 12 decimals are ties (as in the research engine), broken by action, then by target.
  const rounded = (v: number) => Math.round(v * 1e12) / 1e12;
  actions.sort(
    (a, b) =>
      rounded(a.expectedCost) - rounded(b.expectedCost) ||
      TIE_ORDER[a.action] - TIE_ORDER[b.action] ||
      (a.target?.name ?? "").localeCompare(b.target?.name ?? "") ||
      (a.target?.id ?? "").localeCompare(b.target?.id ?? ""),
  );

  const bestAlternative = Math.min(cReschedule, ...options.map((o) => o.planned.total));
  const top = actions[0]!;
  return {
    actions,
    notPossible,
    breakEven: input.resolved ? null : breakEven(cFallback, bestAlternative),
    recommended: top.action,
    recommendedTargetId: top.target?.id ?? null,
    costs: { failure: cFail, fallback: cFallback, reschedule: cReschedule, emergency: cEmergency },
  };
}
