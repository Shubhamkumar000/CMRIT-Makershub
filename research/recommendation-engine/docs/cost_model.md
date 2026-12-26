# Cost model and assumptions

> **The current cost parameters are prototype assumptions and require calibration against real
> operational data.** Costs are in abstract *disruption units*, not money. They are meaningful only
> for comparing actions within one recommendation.

All values live in `config/engine.toml` (tags `[SPEC]` / `[ASSUMPTION]` / `[ENGINEERING]`);
formulas are implemented as pure functions in `src/recommendation_engine/decision/cost_model.py`.
Every response carries `config_fingerprint`, a hash of all decision-relevant settings.

## Symbols

`imp` event importance · `att` attendees · `p` readiness probability · `q` probability that an
emergency fallback relocation succeeds · `L` hours until booking start.

## Formulas

| Quantity | Formula | Default weights | Source |
|---|---|---|---|
| Failure cost | `C_fail = 10 · imp · (1 + att / 20)` | `[costs.failure]` base 10, attendee_scale 20 | SPEC |
| Rescheduling cost | `C_reschedule = 4 · imp + 0.1 · att` | `[costs.reschedule]` | SPEC |
| Relocation cost (per room) | `C_relocate = 1 + 0.02·att + 2·spare_share + 0.5·│Δfloor│ + 1.5·short_notice (+ w_dist·distance/100)` | `[costs.relocation]`; `w_dist = 0` | SPEC (+ optional distance term, weight 0) |
| Spare-capacity share | `spare_share = (capacity − att) / capacity` | — | ASSUMPTION (D3) |
| Short notice | `1` if `L < 1 h` (or the booking has started), else `0` | `[time].short_notice_threshold_hours = 1.0` | SPEC |
| Emergency relocation cost | `C_emergency = 3 + 0.05 · att` | `[costs.emergency]` | SPEC |
| Fallback cost | `C_fallback = q · (C_relocate_fb + C_emergency) + (1 − q) · C_fail` | `q = 0.8` | SPEC formula; `q` ASSUMPTION (D1, placeholder) |
| Fallback relocation | best feasible room, evaluated with `short_notice = 1` | `fallback_relocation_is_short_notice = true` | ASSUMPTION |
| No feasible room | `C_fallback = C_fail` (emergency relocation impossible, `q` effectively 0) | — | ASSUMPTION |

## Expected cost per action

| Action | Expected cost | Feasible when |
|---|---|---|
| REPAIR (wait) | `(1 − p) · C_fallback` | always (`p = 1` if the ticket is `RESOLVED`) |
| RELOCATE → room | `C_relocate(room)` | room passes all hard constraints |
| RESCHEDULE | `C_reschedule` | always |
| PROCEED_DEGRADED | `(1 − p) · impact_factor · C_fail` | rule allows the category, `severity ≤ max_severity`, and the fault disables no required equipment |

The PROCEED_DEGRADED formula and all degraded rules are ASSUMPTIONS (decision D2): if the repair
finishes in time there is no degradation; otherwise the event runs at a fraction `impact_factor` of
the failure cost. Rules (`[degraded.rules.*]`) and which equipment each fault disables
(`[category_equipment]`) are configurable. Defaults: LIGHTING 0.15 (sev ≤ 3), FURNITURE 0.10
(≤ 3), HVAC 0.30 (≤ 2), AUDIO 0.40, NETWORK 0.35, VIDEO_CONFERENCE 0.50, DISPLAY 0.50,
PROJECTOR 0.60 (all ≤ 3), POWER never; unknown category never.

## Event importance

`[event_importance]` (SPEC): TEAM_MEETING 1, MENTOR_SESSION 2, WORKSHOP 2, INVESTOR_PITCH 4.
An explicit `booking.importance` takes precedence. Unknown event types without an explicit
importance are rejected (400) rather than guessed.

## Break-even probability

`p* = 1 − C_alt / C_fallback`, clipped to [0, 1], where `C_alt` is the cheapest action whose cost
does not depend on `p` (best RELOCATE or RESCHEDULE). Waiting is cheapest when `p > p*`.
Reported as `break_even_probability`.

## Worked example (specification example, verified by `tests/test_cost_model.py`)

Investor pitch, importance 4, 40 attendees; ROOM_A on floor 1 is faulted; ROOM_B (60 seats,
floor 2) is free; booking 4 h away; `q = 0.8`; `p = 0.61`.

| Step | Value |
|---|---|
| `C_fail = 10·4·(1 + 40/20)` | 120.00 |
| `C_reschedule = 16 + 4` | 20.00 |
| `C_relocate(B) = 1 + 0.8 + 2·(20/60) + 0.5·1 + 0` | 2.97 |
| `C_relocate_fb(B)` (short notice) | 4.47 |
| `C_emergency = 3 + 2` | 5.00 |
| `C_fallback = 0.8·(4.47 + 5) + 0.2·120` | 31.57 |
| `E[REPAIR] = 0.39 · 31.57` | 12.31 |
| Ranking | RELOCATE (2.97) < REPAIR (12.31) < RESCHEDULE (20.00) |
| `p* = 1 − 2.97 / 31.57` | 0.906 |

## Observation for the research

With these weights relocation typically costs ~2–5 units while a failed event costs ≥ 10.5, so
waiting wins only at very high readiness probabilities (≈ 90 %+). Conclusions about how often each
action is recommended are therefore dominated by the prototype weights and by `q`, which is why
they must be calibrated (e.g. from the feedback log) before operational use.

## Deterministic tie-breaking

Equal expected costs (to 12 decimals) are ordered by `[decision].tie_break_order`
(REPAIR, PROCEED_DEGRADED, RELOCATE, RESCHEDULE), then by `room_id`.
