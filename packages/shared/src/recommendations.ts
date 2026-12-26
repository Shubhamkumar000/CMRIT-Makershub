import { z } from "zod";

// The recommendation engine: when a fault threatens a booking, which action disrupts least?
// Research basis: "AI-Driven Decision Support for Shared Booking Facilities Using Probabilistic Repair-Time
// Prediction" (Dhar, Kumar, Seetha, Archana K). Equation numbers in comments refer to that paper.
// The engine only recommends; the admin decides and the app carries out the decision.

// --- Fault types -----------------------------------------------------------------------------------------------------

// What broke. Equipment types describe a thing (and are offered as booking requirements); room types describe a
// problem with the space itself. `typicalHours` is the starting guess for a repair, in MakerSpace working hours
// (technicians work during opening hours); `spread` is the log-normal sigma of that guess. Both are replaced by what
// the MakerSpace's own resolved tickets show as they accumulate. The admin can change the typical hours in Settings.
export const FAULT_TYPES = [
  "PROJECTOR",
  "DISPLAY",
  "AUDIO",
  "VIDEO_CONFERENCE",
  "COMPUTER",
  "MACHINE",
  "NETWORK",
  "HVAC",
  "LIGHTING",
  "POWER",
  "FURNITURE",
  "DOOR",
  "CLEANING",
  "OTHER",
] as const;
export type FaultType = (typeof FAULT_TYPES)[number];

// Degraded operation ("go ahead anyway") is allowed only when the rule allows it, the fault is no worse than
// `maxSeverity`, and the fault does not disable equipment the booking needs. Expected cost (6):
// (1 - p) * impact * C_fail. Never for power faults or anything unusable.
export type DegradedRule = { allowed: boolean; maxSeverity: Severity; impact: number };

export type FaultTypeInfo = {
  label: string;
  scope: "equipment" | "room";
  typicalHours: number;
  spread: number;
  degraded: DegradedRule;
  // Equipment types this fault puts out of action (for room faults, e.g. a power cut stops every device).
  disables: readonly FaultType[];
};

const EQUIPMENT_THAT_NEEDS_POWER: readonly FaultType[] = [
  "PROJECTOR",
  "DISPLAY",
  "AUDIO",
  "VIDEO_CONFERENCE",
  "COMPUTER",
  "MACHINE",
  "NETWORK",
];

export const FAULT_TYPE_INFO: Record<FaultType, FaultTypeInfo> = {
  PROJECTOR: {
    label: "Projector",
    scope: "equipment",
    typicalHours: 2,
    spread: 0.9,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.6 },
    disables: ["PROJECTOR"],
  },
  DISPLAY: {
    label: "Screen / display",
    scope: "equipment",
    typicalHours: 3,
    spread: 0.9,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.5 },
    disables: ["DISPLAY"],
  },
  AUDIO: {
    label: "Sound / microphone",
    scope: "equipment",
    typicalHours: 2,
    spread: 0.9,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.4 },
    disables: ["AUDIO"],
  },
  VIDEO_CONFERENCE: {
    label: "Video call setup",
    scope: "equipment",
    typicalHours: 3,
    spread: 0.9,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.5 },
    disables: ["VIDEO_CONFERENCE"],
  },
  COMPUTER: {
    label: "Computer / laptop",
    scope: "equipment",
    typicalHours: 6,
    spread: 1.0,
    degraded: { allowed: true, maxSeverity: "minor", impact: 0.5 },
    disables: ["COMPUTER"],
  },
  MACHINE: {
    label: "Machine / tool",
    scope: "equipment",
    typicalHours: 8,
    spread: 1.1,
    degraded: { allowed: true, maxSeverity: "minor", impact: 0.5 },
    disables: ["MACHINE"],
  },
  NETWORK: {
    label: "Wi-Fi / network",
    scope: "room",
    typicalHours: 4,
    spread: 1.0,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.35 },
    disables: ["NETWORK", "VIDEO_CONFERENCE"],
  },
  HVAC: {
    label: "AC / fan",
    scope: "room",
    typicalHours: 8,
    spread: 1.0,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.3 },
    disables: [],
  },
  LIGHTING: {
    label: "Lights",
    scope: "room",
    typicalHours: 3,
    spread: 0.9,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.15 },
    disables: [],
  },
  POWER: {
    label: "Power / electrical",
    scope: "room",
    typicalHours: 4,
    spread: 1.0,
    degraded: { allowed: false, maxSeverity: "minor", impact: 1 },
    disables: EQUIPMENT_THAT_NEEDS_POWER,
  },
  FURNITURE: {
    label: "Furniture",
    scope: "room",
    typicalHours: 6,
    spread: 1.0,
    degraded: { allowed: true, maxSeverity: "major", impact: 0.1 },
    disables: [],
  },
  DOOR: {
    label: "Door / lock",
    scope: "room",
    typicalHours: 4,
    spread: 1.0,
    degraded: { allowed: true, maxSeverity: "minor", impact: 0.2 },
    disables: [],
  },
  CLEANING: {
    label: "Cleaning / spill",
    scope: "room",
    typicalHours: 1,
    spread: 0.8,
    degraded: { allowed: true, maxSeverity: "minor", impact: 0.2 },
    disables: [],
  },
  OTHER: {
    label: "Something else",
    scope: "room",
    typicalHours: 6,
    spread: 1.1,
    degraded: { allowed: false, maxSeverity: "minor", impact: 1 },
    disables: [],
  },
};

export const EQUIPMENT_TYPES = FAULT_TYPES.filter((t) => FAULT_TYPE_INFO[t].scope === "equipment");
export const ROOM_FAULT_TYPES = FAULT_TYPES.filter((t) => FAULT_TYPE_INFO[t].scope === "room");
// What a booking of a room can say it needs (things that sit in rooms; machines are booked directly).
export const ROOM_EQUIPMENT_TYPES = [
  "PROJECTOR",
  "DISPLAY",
  "AUDIO",
  "VIDEO_CONFERENCE",
  "COMPUTER",
  "NETWORK",
] as const;
export type RoomEquipmentType = (typeof ROOM_EQUIPMENT_TYPES)[number];

// A first guess at what kind of thing an item is, from its name and category. The admin confirms it.
const TYPE_KEYWORDS: Array<[FaultType, RegExp]> = [
  ["PROJECTOR", /\bprojectors?\b/i],
  ["VIDEO_CONFERENCE", /\b(video ?conf\w*|webcams?|cameras?|zoom|teams|vc)\b/i],
  ["DISPLAY", /\b(displays?|screens?|monitors?|tvs?|televisions?|smart ?boards?|panels?)\b/i],
  ["AUDIO", /\b(audio|speakers?|mics?|microphones?|sound|amplifiers?|pa system)\b/i],
  ["COMPUTER", /\b(computers?|laptops?|desktops?|pcs?|workstations?|imacs?|macs?)\b/i],
  [
    "MACHINE",
    /\b(3d|printers?|laser|cnc|lathes?|drills?|saws?|solder\w*|oscilloscopes?|mills?|cutters?|machines?|tools?|robots?|robotic arms?|routers? \(cnc\))\b/i,
  ],
  ["NETWORK", /\b(wi-?fi|network|internet|lan|ethernet|router)\b/i],
  ["HVAC", /\b(ac|a\/c|air ?con\w*|hvac|fans?|coolers?|heaters?|air conditioner)\b/i],
  ["LIGHTING", /\b(lights?|lighting|lamps?|bulbs?|tube ?lights?)\b/i],
  ["POWER", /\b(power|sockets?|plugs?|electric\w*|switch ?boards?|ups|wiring|mcb)\b/i],
  ["FURNITURE", /\b(chairs?|tables?|desks?|benches?|stools?|furniture|cupboards?|shel(f|ves)|whiteboards?)\b/i],
  ["DOOR", /\b(doors?|locks?|keys?)\b/i],
  ["CLEANING", /\b(clean\w*|spill\w*|dirt\w*|dust\w*|leak\w*|water)\b/i],
];
export const guessFaultType = (...texts: string[]): FaultType => {
  const text = texts.join(" ");
  return TYPE_KEYWORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? "OTHER";
};

// --- Severity ---------------------------------------------------------------------------------------------------------

export const SEVERITIES = ["minor", "major", "unusable"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const SEVERITY_LABELS: Record<Severity, string> = {
  minor: "Minor: still works",
  major: "Major: partly works",
  unusable: "Can't be used",
};
// The question the person reporting answers.
export const SEVERITY_QUESTION = "Can it still be used?";
export const SEVERITY_ANSWERS: Record<Severity, string> = {
  minor: "Yes, mostly",
  major: "Partly",
  unusable: "Not at all",
};
export const severityRank = (s: Severity) => SEVERITIES.indexOf(s);

// --- What a booking is for ------------------------------------------------------------------------------------------

// Importance I in the cost model (5): meeting 1, mentor session or workshop 2, investor pitch 4 (paper). Events the
// admin runs (hackathons, talks) are public and planned weeks ahead, so they weigh like a pitch.
export const BOOKING_PURPOSES = ["meeting", "mentor_session", "workshop", "pitch", "class", "other"] as const;
export type BookingPurpose = (typeof BOOKING_PURPOSES)[number];
export const BOOKING_PURPOSE_LABELS: Record<BookingPurpose, string> = {
  meeting: "Team meeting",
  mentor_session: "Mentor session",
  workshop: "Workshop",
  pitch: "Investor pitch / demo day",
  class: "Class / lab session",
  other: "Something else",
};
export const PURPOSE_IMPORTANCE: Record<BookingPurpose, number> = {
  meeting: 1,
  mentor_session: 2,
  workshop: 2,
  pitch: 4,
  class: 2,
  other: 1,
};
export const EVENT_IMPORTANCE = 4;
// Someone using a machine on their own.
export const MACHINE_USE_IMPORTANCE = 1;

// --- Cost model (paper, eq. 5) --------------------------------------------------------------------------------------

// Prototype weights from the paper, kept identical so the system matches the research. They are assumptions in
// "disruption points" (not money) and should be calibrated against the decision log over time.
export const COST_WEIGHTS = {
  failure: { base: 10, attendeeScale: 20 }, // C_fail = 10 I (1 + A/20)
  reschedule: { importanceWeight: 4, attendeeWeight: 0.1 }, // C_res = 4 I + 0.1 A
  relocation: { base: 1, attendeeWeight: 0.02, spareCapacityWeight: 2, floorWeight: 0.5, shortNoticePenalty: 1.5 },
  emergency: { base: 3, attendeeWeight: 0.05 }, // C_em = 3 + 0.05 A
  emergencySuccess: 0.8, // q
  shortNoticeHours: 1,
} as const;

// Bookings further ahead than this are looked at once they come closer.
export const RECOMMENDATION_HORIZON_HOURS = 72;
// How often an open recommendation is checked again, at most.
export const RECHECK_MINUTES = 30;

// --- Actions ----------------------------------------------------------------------------------------------------------

export const ACTIONS = ["wait", "move", "reschedule", "proceed"] as const;
export type RecommendationAction = (typeof ACTIONS)[number];
export const ACTION_LABELS: Record<RecommendationAction, string> = {
  wait: "Wait for the repair",
  move: "Move",
  reschedule: "Reschedule",
  proceed: "Go ahead as planned",
};

// --- API shapes -------------------------------------------------------------------------------------------------------

export const RECOMMENDATION_STATUSES = ["needs_decision", "monitoring", "closed"] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

export type PredictorTier = "starting_guess" | "learned" | "model";

export type ScoredAction = {
  action: RecommendationAction;
  // For "move": where to.
  target: { id: string; name: string; seats: number | null; floor: number | null } | null;
  expectedCost: number;
  // The terms that make up the cost, for the "why" panel.
  breakdown: Record<string, number>;
  summary: string;
};

export type RejectedOption = { id: string; name: string; reasons: string[] };

export type Evaluation = {
  evaluatedAt: string;
  // The readiness probability p = P(T ≤ L) (1), conditioned on the time the repair has been open (8).
  probabilityReady: number;
  // Working hours the technicians have before the booking starts, and that have already gone into the repair.
  workingHoursLeft: number;
  workingHoursElapsed: number;
  hoursUntilStart: number;
  // Repair-time estimate (remaining, working hours).
  estimate: { median: number; low: number; high: number };
  predictor: { tier: PredictorTier; basis: number; version: string };
  actions: ScoredAction[];
  notPossible: Array<{ action: RecommendationAction; reason: string }>;
  rejected: RejectedOption[];
  // Waiting is the cheaper choice only above this readiness (7).
  breakEven: number | null;
  recommended: RecommendationAction;
  recommendedTargetId: string | null;
  explanation: string;
};

export type RecommendationSubject = {
  kind: "booking" | "event";
  id: string;
  title: string;
  itemId: string;
  itemName: string;
  isRoom: boolean;
  startsAt: string;
  endsAt: string;
  purpose: BookingPurpose | "event" | "machine_use";
  attendees: number;
  importance: number;
  ownerName: string;
  reference: string;
};

export type RecommendationView = {
  id: string;
  ticketId: string;
  ticketReference: string;
  ticketTitle: string;
  faultType: FaultType;
  severity: Severity;
  status: RecommendationStatus;
  subject: RecommendationSubject;
  latest: Evaluation;
  decision: {
    action: RecommendationAction;
    targetId: string | null;
    targetName: string | null;
    followedRecommendation: boolean;
    reason: string;
    by: string;
    at: string;
  } | null;
  // Set when the advice changed after the admin decided to wait (or go ahead).
  adviceChanged: boolean;
  closedReason: string;
  outcome: { readyInTime: boolean | null; recordedAt: string } | null;
  history: Array<{
    at: string;
    probabilityReady: number;
    recommended: RecommendationAction;
    targetName: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
};

export const decideRecommendationSchema = z
  .object({
    action: z.enum(ACTIONS, { error: "Choose an action" }),
    targetId: z.string().max(40).nullable().default(null),
    // Required when the admin does not follow the recommendation.
    reason: z.string().trim().max(500, "Keep the reason under 500 characters").default(""),
  })
  .refine((v) => v.action !== "move" || Boolean(v.targetId), {
    path: ["targetId"],
    message: "Choose where to move it",
  });
export type DecideRecommendationInput = z.output<typeof decideRecommendationSchema>;

export const adminRecommendationsQuerySchema = z.object({
  status: z.enum([...RECOMMENDATION_STATUSES, "open"]).optional(),
  ticketId: z.string().max(40).optional(),
});
export type AdminRecommendationsQuery = z.output<typeof adminRecommendationsQuerySchema>;

// Settings → repair estimates: the admin's starting guess per fault type (working hours).
export const repairEstimatesSchema = z.object({
  // Only the types sent change (partialRecord: a full record would demand every type).
  typicalHours: z.partialRecord(
    z.enum(FAULT_TYPES),
    z.number({ error: "Enter hours" }).min(0.25, "At least 15 minutes").max(400, "At most 400 working hours"),
  ),
});
export type RepairEstimatesInput = z.output<typeof repairEstimatesSchema>;

export type RepairEstimateView = {
  faultType: FaultType;
  label: string;
  startingGuessHours: number;
  // From the MakerSpace's own tickets.
  resolvedCount: number;
  openCount: number;
  tier: PredictorTier;
  median: number;
  low: number;
  high: number;
};
