# Integration guide

This document is the contract between the **Recommendation Engine** and any application that
calls it (the "existing application"). It is sufficient to integrate without reading the engine's
source code.

| | |
|---|---|
| Engine version | `0.1.0` (`engine_version` in every response) |
| Transport | HTTP/JSON (FastAPI). Interactive docs at `/docs`, OpenAPI at `/openapi.json` |
| Exact schemas | [`docs/schemas/`](schemas/) — JSON Schema (draft 2020-12), generated from the code |
| Examples | [`examples/`](../examples/) — real requests and responses produced by the engine |

## 1. Principles

* **Standalone.** The engine has its own configuration, models and data. It imports nothing from,
  and makes no calls to, the existing application.
* **Stateless.** Every call carries the complete current state (ticket, booking, candidate rooms,
  operational context). The engine stores nothing between calls, except optional feedback lines.
* **Recommends, never executes.** It never moves, cancels or reschedules a booking and never
  closes a ticket. Every response has `"requires_human_approval": true`. The existing application
  shows the recommendation to an administrator, who decides.
* **Deterministic.** Same request (including `evaluation_time`) + same model artifacts + same
  configuration ⇒ the same response (apart from `generated_at`). `recommendation_id` is a content
  hash of exactly those inputs.

## 2. Running the engine

```bash
cd recommendation-engine
pip install -r requirements.txt
python scripts/train_models.py          # optional: without it the baseline model is used
uvicorn api.main:app --host 0.0.0.0 --port 8000
```

Measured on a laptop (Apple Silicon, Python 3.12): the first request takes ~0.7 s while model
artifacts load; subsequent requests take ~1–2 ms of engine time. Run several workers
(`uvicorn --workers N`) for concurrency; each worker loads its own models.

**Authentication: Not implemented in standalone version.** There is no login, token or API-key
check, and CORS is not enabled. Deploy the engine on a private network or behind the existing
application's API gateway / reverse proxy, which should enforce authentication (e.g. mTLS or a
service token) before requests reach the engine.

**Database: Standalone engine does not depend on the application's database.** It never reads
from or writes to it. The only file it writes at runtime is the optional feedback log
(`results/feedback.jsonl`, can be disabled in `config/engine.toml`).

## 3. Integration sequence

```
Existing Application
        │
        │ POST /recommendations   (ticket + booking + candidate rooms + context)
        ▼
Recommendation Engine
        │
        ├── Predict repair time      (distribution, not a single ETA)
        ├── Calculate readiness      P(repair done before booking start)
        ├── Find feasible rooms      (hard constraints: active, free, capacity, equipment)
        ├── Calculate expected costs (REPAIR / RELOCATE / RESCHEDULE / PROCEED_DEGRADED)
        └── Return recommendation    (ranked alternatives + explanation)
        │
        ▼
Existing Application
        │
        ├── Display recommendation to admin (recommended action, alternatives, explanation)
        ├── Admin accepts / rejects / modifies  → the APPLICATION executes the change
        ├── (optional) POST /recommendations/feedback
        └── When state changes or at next_reevaluation_at:
                POST /recommendations/reevaluate  (current state + previous recommendation)
```

Typical triggers for calling the engine:

1. A fault ticket is created for a room that has an upcoming booking → `POST /recommendations`
   for each affected booking.
2. Something relevant changes (time passes, ticket status changes, booking edited, a room is
   booked or freed, technician availability changes) → `POST /recommendations/reevaluate`.
   `next_reevaluation_at` in each response is a suggested time; the engine schedules nothing.

## 4. Endpoints

| Method & path | Purpose | Success | Schema (request → response) |
|---|---|---|---|
| `GET /health` | Liveness + which model would serve requests | 200 (503 if no model at all) | → `health_response` |
| `GET /models` | Availability of every model, calibration layer and classifier | 200 | → `models_response` |
| `POST /recommendations` | Produce a recommendation | 200 | `recommendation_request` → `recommendation_response` |
| `POST /recommendations/reevaluate` | Re-run on the current state; explain changes | 200 | `reevaluation_request` → `reevaluation_response` |
| `POST /recommendations/feedback` | Record the administrator's decision / outcome (optional) | 200 | `feedback_request` → `feedback_response` |

Headers: send `Content-Type: application/json`. Optionally send `X-Request-ID` (1–64 chars of
`A-Z a-z 0-9 . _ -`); it is echoed back and appears in every engine log line for that request.
Otherwise the engine generates one.

## 5. Request — `POST /recommendations`

Exact schema: [`schemas/recommendation_request.schema.json`](schemas/recommendation_request.schema.json).
Full example: [`examples/sample_request.json`](../examples/sample_request.json).

**Unknown fields are rejected (400)**, so a misspelt field such as `required_equipments` cannot
silently drop a constraint. Code values (categories, event types, equipment, statuses) are
case-insensitive and normalised (`"investor pitch"` → `INVESTOR_PITCH`).

### `ticket` (required)

| Field | Type | Req. | Notes |
|---|---|---|---|
| `ticket_id` | string (1–64) | ✔ | Your identifier; echoed back |
| `category` | string \| null | | e.g. `PROJECTOR`, `HVAC`, `LIGHTING`, `AUDIO`, `NETWORK`, `VIDEO_CONFERENCE`, `DISPLAY`, `FURNITURE`, `POWER`. If missing, the auxiliary classifier may infer it from `description` (reported in `ticket_category`) |
| `subcategory` | string \| null | | e.g. `DISPLAY_FAILURE` |
| `severity` | int 1–5 | ✔ | 1 = cosmetic … 5 = room unusable |
| `priority` | int 1–5 | ✔ | 1 = most urgent … 5 = least urgent |
| `description` | string ≤ 2000 | | Free text. Used only by the category classifier; never logged |
| `room_id` | string | ✔ | The faulted room. Must equal `booking.room_id` |
| `created_at` | ISO-8601 datetime | ✔ | When the fault was reported (the repair clock starts here) |
| `status` | `OPEN` \| `IN_PROGRESS` \| `RESOLVED` | | Default `OPEN`. `RESOLVED` ⇒ room treated as ready |

### `booking` (required)

| Field | Type | Req. | Notes |
|---|---|---|---|
| `booking_id` | string | ✔ | Echoed back |
| `room_id` | string | ✔ | Must equal `ticket.room_id` |
| `start_time`, `end_time` | ISO-8601 datetime | ✔ | `end_time` > `start_time` |
| `event_type` | string | ✔ | Configured mapping: `TEAM_MEETING`=1, `MENTOR_SESSION`=2, `WORKSHOP`=2, `INVESTOR_PITCH`=4 |
| `importance` | int 1–5 \| null | | Overrides the event-type mapping. Required if `event_type` is not mapped |
| `attendees` | int ≥ 1 | ✔ | |
| `required_equipment` | string[] | | e.g. `["PROJECTOR","WHITEBOARD"]` |

### `facilities` (optional list, ≤ 500)

Every room that could host the booking. **Include the faulted room too** if you know its floor:
it is never a candidate, but its `floor` is used for the floor-difference cost (otherwise the
difference is taken as 0 and a warning is returned).

| Field | Type | Req. | Notes |
|---|---|---|---|
| `room_id` | string | ✔ | Unique within the list |
| `capacity` | int ≥ 1 | ✔ | |
| `floor` | int \| null | | |
| `equipment` | string[] | | |
| `status` | `ACTIVE` \| `INACTIVE` \| `MAINTENANCE` | | Default `ACTIVE`; only `ACTIVE` rooms are feasible |
| `available` | bool | | Default `true`; `false` excludes the room |
| `busy_intervals` | `[{start, end}]` | | Existing reservations. Any overlap with the booking window excludes the room (back-to-back is fine) |
| `distance_m` | number \| null | | Optional; its cost weight is 0 by default |
| `building` | string \| null | | Informational |

An empty list is valid: the response then has `status = NO_ALTERNATIVE_ROOM`.

### `operational_context` (optional)

| Field | Type | Notes |
|---|---|---|
| `open_ticket_count` | int ≥ 0 \| null | Current open maintenance tickets |
| `technicians_available` | int ≥ 0 \| null | Technicians on shift |
| `evaluation_time` | ISO-8601 \| null | The logical "now". **Send it** for reproducible results; defaults to the server clock |

### Time convention

Naive timestamps (`2026-09-24T14:00:00`) mean facility-local time. Timestamps with an offset
(`...+05:30`, `...Z`) are converted to UTC and calendar features use `[time].facility_timezone`.
Do not mix both styles in one request (400 `MIXED_TIMEZONES`).

## 6. Response — `POST /recommendations`

Exact schema: [`schemas/recommendation_response.schema.json`](schemas/recommendation_response.schema.json).
Full example: [`examples/sample_response.json`](../examples/sample_response.json). Abridged:

```json
{
  "recommendation_id": "REC-c98a022a41f4",
  "status": "SUCCESS",
  "requires_human_approval": true,
  "engine_version": "0.1.0",
  "config_version": "prototype-v1",
  "config_fingerprint": "1f63434206bc",
  "evaluated_at": "2026-09-24T10:00:00",
  "generated_at": "2026-09-24T12:24:51",
  "ticket_id": "T001", "booking_id": "B001", "affected_room_id": "ROOM_A",
  "recommended_action": {"rank": 1, "action": "RELOCATE", "room_id": "ROOM_C",
                         "expected_cost": 2.0222, "cost_breakdown": {"base": 1.0, "attendees": 0.8,
                         "spare_capacity": 0.2222, "floor_difference": 0.0, "short_notice": 0.0,
                         "distance": 0.0}, "reason": "ROOM_C fits 40 attendees (capacity 45) ..."},
  "alternatives": [ {"rank": 1, "action": "RELOCATE", "room_id": "ROOM_C", "expected_cost": 2.0222, "...": "..."},
                    {"rank": 2, "action": "RELOCATE", "room_id": "ROOM_B", "expected_cost": 2.9667, "...": "..."},
                    {"rank": 3, "action": "REPAIR", "room_id": null, "expected_cost": 4.1809, "...": "..."},
                    {"rank": 4, "action": "RESCHEDULE", "room_id": null, "expected_cost": 20.0, "...": "..."} ],
  "infeasible_actions": [{"action": "PROCEED_DEGRADED", "room_id": null,
                          "reason": "The PROJECTOR fault disables PROJECTOR, which the booking requires."}],
  "repair_prediction": {"model_requested": "lightgbm_quantile", "model_used": "lightgbm_quantile",
                        "fallback_used": false, "fallback_reason": null, "calibrated": true,
                        "quantiles": {"q10": 0.7175, "q25": 1.0995, "q50": 1.5175, "q75": 2.4983, "q90": 5.1536},
                        "median_hours": 1.5175, "lower_bound_hours": 0.7175, "upper_bound_hours": 5.1536,
                        "interval_level": 0.8, "probability_ready": 0.8643,
                        "hours_until_booking": 4.0, "elapsed_repair_hours": 1.0,
                        "conditioned_on_elapsed": true, "warnings": []},
  "break_even_probability": 0.9344,
  "candidate_rooms": {"feasible": ["ROOM_B", "ROOM_C"],
                      "rejected": [{"room_id": "ROOM_D", "reasons": ["BUSY_DURING_BOOKING", "INSUFFICIENT_CAPACITY"],
                                    "details": ["booked 13:00-15:00", "capacity 30 < 40 attendees"]}]},
  "ticket_category": {"category_used": "PROJECTOR", "category_source": "PROVIDED", "classifier_confidence": null},
  "booking_importance": 4, "importance_source": "PROVIDED",
  "explanation": "Repair-time model: lightgbm_quantile. Predicted median repair time 1.5 h ...",
  "warnings": [],
  "next_reevaluation_at": "2026-09-24T10:30:00"
}
```

(Values shown are from the synthetic example and depend on the trained artifacts.)

### Field semantics

| Field | Meaning / how to use it |
|---|---|
| `status` | `SUCCESS`; `NO_ALTERNATIVE_ROOM` (no room passed the hard constraints — the recommendation is among REPAIR / RESCHEDULE / PROCEED_DEGRADED); `REPAIR_RESOLVED` (ticket resolved; room ready). `recommended_action` is **always an object**, whatever the status |
| `recommended_action` | Identical to `alternatives[0]`. Show it prominently |
| `alternatives` | **Every feasible action**, ranked by expected cost (one RELOCATE entry per feasible room). Show them; the admin may choose another |
| `expected_cost` | Expected disruption cost in *prototype cost units* (not money). Compare within one response only |
| `cost_breakdown` | Terms of the cost formula (sums to `expected_cost` for RELOCATE/RESCHEDULE; `probability_not_ready × fallback_cost` for REPAIR) |
| `infeasible_actions` | Actions considered and excluded, with the reason |
| `repair_prediction` | Repair-time uncertainty. `probability_ready` is the key input to the decision. `fallback_used`/`fallback_reason` report if the requested model was unavailable |
| `break_even_probability` | Readiness probability above which waiting would beat the best alternative. Useful context for the admin |
| `candidate_rooms.rejected` | Why each other room was excluded |
| `ticket_category` | `category_source`: `PROVIDED`, `CLASSIFIER` (inferred; `classifier_confidence` given) or `UNKNOWN` |
| `explanation` | Deterministic text generated from the computed values (no LLM). Safe to display as-is |
| `warnings` | Non-fatal caveats (unknown floor, missing category, booking already started, …). Display them |
| `recommendation_id` | Use it to link feedback and re-evaluations |
| `config_fingerprint`, `engine_version` | Store them with the recommendation for traceability |

Floats are rounded to 4 decimals in responses; ranking uses full precision.

## 7. Re-evaluation — `POST /recommendations/reevaluate`

Body ([schema](schemas/reevaluation_request.schema.json), [example](../examples/sample_reevaluate_request.json)):

```json
{
  "request": { "...": "the CURRENT state, same shape as POST /recommendations" },
  "current_time": "2026-09-24T12:00:00",
  "previous_recommendation": { "...": "optional: the previous response, echoed back as-is" }
}
```

* `current_time` (required) overrides `request.operational_context.evaluation_time`.
* `previous_recommendation` may be the full previous response (extra fields are ignored) or just
  `recommendation_id`, `evaluated_at`, `recommended_action`, `repair_prediction.probability_ready`,
  `candidate_rooms.feasible`.
* Update `ticket.status` (e.g. `IN_PROGRESS`, `RESOLVED`), `booking`, `facilities[].busy_intervals`
  / `available`, and `operational_context` to reflect reality before calling.

Response ([schema](schemas/reevaluation_response.schema.json), [example](../examples/sample_reevaluate_response.json)):
`recommendation` (a full recommendation as in §6), `previous_recommendation_id`, and
`change_summary` (when a previous recommendation was supplied):

```json
"change_summary": {
  "action_changed": true,
  "previous_action": "RELOCATE", "new_action": "RELOCATE",
  "previous_room_id": "ROOM_C", "new_room_id": "ROOM_B",
  "probability_ready_previous": 0.8643, "probability_ready_current": 0.4989, "probability_ready_delta": -0.3654,
  "rooms_no_longer_feasible": ["ROOM_C"], "rooms_newly_feasible": [],
  "reasons": ["Evaluation time advanced by 2.0 h (10:00 -> 12:00).",
              "Readiness probability changed from 86% to 50%.",
              "ROOM_C is no longer feasible (booked 14:00-15:00).",
              "Recommended action changed from relocating to ROOM_C to relocating to ROOM_B."]
}
```

Readiness accounts for elapsed time: if the ticket has been open `e` hours without being fixed, the
engine uses `P(T ≤ e + L | T > e)`, so waiting longer does not look artificially good.

## 8. Feedback — `POST /recommendations/feedback` (optional)

([schema](schemas/feedback_request.schema.json), [example](../examples/sample_feedback.json))

```json
{"recommendation_id": "REC-c98a022a41f4", "selected_action": "RELOCATE", "selected_room_id": "ROOM_C",
 "admin_action": "ACCEPT", "actual_outcome": "Booking moved; event ran as planned.",
 "actual_repair_hours": 2.4, "timestamp": "2026-09-24T10:07:00"}
```

`admin_action`: `ACCEPT` | `REJECT` | `MODIFY`. Response: `{"status": "RECORDED",
"recommendation_id": "...", "stored": true}` (`stored: false` when disabled in config). Feedback is
appended to a JSON Lines file for later analysis (e.g. calibrating costs and models against real
outcomes). It never changes a recommendation. No database is required.

## 9. Error handling

All errors use one envelope ([schema](schemas/error_response.schema.json), [example](../examples/sample_error.json)):

```json
{"status": "ERROR", "error": {"code": "INVALID_BOOKING_TIME",
  "message": "booking: booking.end_time must be after booking.start_time.",
  "details": [{"loc": ["booking"], "type": "invalid_booking_time", "msg": "..."}]}}
```

| HTTP | `error.code` | Cause | Client action |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Malformed JSON, missing/unknown field, wrong type or range (`details[].loc` points to the field) | Fix the request |
| 400 | `INVALID_BOOKING_TIME` | `end_time` ≤ `start_time` | Fix the booking |
| 400 | `ROOM_MISMATCH` | `booking.room_id` ≠ `ticket.room_id` | Send the booking of the faulted room |
| 400 | `DUPLICATE_ROOM` | Same `room_id` twice in `facilities` | De-duplicate |
| 400 | `MIXED_TIMEZONES` | Naive and offset timestamps mixed | Use one convention |
| 400 | `TICKET_IN_FUTURE` | `ticket.created_at` after the evaluation time | Check clocks / `evaluation_time` |
| 400 | `BOOKING_ALREADY_ENDED` | Booking ended before the evaluation time | Nothing to decide |
| 400 | `UNKNOWN_EVENT_TYPE` | `event_type` not mapped and no `importance` | Send `importance` (known types in `details`) |
| 503 | `MODEL_UNAVAILABLE` | No repair-time model at all (not even the baseline, e.g. training data missing) | Operational issue; see `/models` |
| 500 | `INTERNAL_ERROR` | Unexpected failure (no internals are exposed) | Retry; check engine logs with the `X-Request-ID` |

Not errors (HTTP 200): no feasible alternative room (`status: NO_ALTERNATIVE_ROOM`), a booking
already in progress (readiness 0 + warning), a missing category (warning), the primary model being
unavailable (fallback reported in `repair_prediction`).

## 10. Model selection and fallback

* Requested model: `[prediction].primary_model` (default `lightgbm_quantile`, conformally
  calibrated by MAPIE when the calibration artifact exists → `calibrated: true`).
* If it cannot be used (artifact missing, library failure, prediction error) the engine tries
  `[prediction].fallback_chain` in order (default `ngboost` → `per_category_baseline`).
* The response **always** states `model_requested`, `model_used`, `fallback_used` and
  `fallback_reason`; a fallback is never presented as the requested model.
* The per-category baseline needs no ML library; if its artifact is missing it is fitted from the
  training data at start-up. Only if that is impossible does the engine return 503.
* `GET /health` → `active_model`, `fallback_active`, `calibration_available`.
  `GET /models` → every model with `available` and `reason`.
* `random_survival_forest` (experimental) and `decision_tree` (comparison) are never used unless
  configured explicitly.

Recommended display: show `model_used`; if `fallback_used` is true, show a small notice such as
"Repair-time estimate from fallback model (reason: …)".

## 11. Mapping from the existing application

The engine does not assume your schema. Map your data as follows:

| Engine field | Typical source in your application |
|---|---|
| `ticket.*` | Maintenance / fault ticket record (id, category, severity, priority, description, room, created time, status) |
| `booking.*` | The booking in the faulted room that starts after the fault (id, room, times, event type, attendees, equipment requirements) |
| `facilities[]` | Rooms that could host it: capacity, floor, equipment, active/maintenance status, and **their existing reservations overlapping the booking window** as `busy_intervals` |
| `operational_context` | Current count of open tickets and technicians on shift; your server's current time as `evaluation_time` |

If your category or event-type codes differ, either translate them before calling or add the
event types to `[event_importance]` (and fault categories to `[category_equipment]` /
`[degraded.rules]`) in `config/engine.toml`. Models must be retrained on your data before their
predictions are meaningful for your facilities (see README, "Training on your own data").

## 12. Versioning and stability

* The request/response shapes above are the stable contract. Future changes will be **additive**
  (new optional request fields, new response fields); clients must ignore unknown response fields.
* `engine_version` changes with code; `config_version` / `config_fingerprint` change whenever a
  cost weight, rule or model setting changes. Store them with each recommendation.
* Regenerate the schemas with `python scripts/export_schemas.py`; a test fails if they drift.

## 13. Integration checklist

- [ ] Engine reachable only from the application (network or gateway authentication in place)
- [ ] `GET /health` monitored (`status`, `fallback_active`)
- [ ] Application sends `evaluation_time` and includes the faulted room in `facilities`
- [ ] `busy_intervals` populated from your reservation data
- [ ] UI shows recommended action, all alternatives, explanation, warnings and model/fallback note
- [ ] Admin decision executed by the application, not the engine
- [ ] Re-evaluation triggered on relevant state changes (and optionally at `next_reevaluation_at`)
- [ ] `recommendation_id`, `engine_version` and `config_fingerprint` stored with the decision
- [ ] (optional) feedback posted after the booking
