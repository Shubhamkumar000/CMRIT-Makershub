# Sample requests (SYNTHETIC)

Ready-made inputs for the engine, one situation per file. Each file is a complete body for
`POST /recommendations`.

**Run all of them (one line each):**
```bash
python scripts/run_samples.py
```

**Full report for one file:**
```bash
python -m recommendation_engine --request my_requests/03_proceed_degraded_lighting.json
```

**In the browser:** open http://127.0.0.1:8000/docs → POST /recommendations → Try it out →
paste the whole file into Request body → Execute.

| File | Situation | What the engine does (with the trained models) |
|---|---|---|
| `01_relocate_projector_pitch.json` | Projector fails 5 h before a 40-person investor pitch; ROOM_C too small | Relocate to ROOM_B (86 % ready is below the ~93 % break-even) |
| `02_repair_plenty_of_time.json` | Minor projector connection issue; booking is tomorrow afternoon | Repair in place (almost certainly fixed in time) |
| `03_proceed_degraded_lighting.json` | Two lights flickering; 6-person team meeting in 1 h | Proceed degraded (lighting does not stop a small meeting) |
| `04_reschedule_no_room_fits.json` | Severe AC failure; 90-person workshop in 45 min; no room fits | Reschedule (`NO_ALTERNATIVE_ROOM`) |
| `05_ticket_already_resolved.json` | Microphone ticket already marked RESOLVED | Repair in place at cost 0 (`REPAIR_RESOLVED`); the room is treated as ready whatever the model predicted |
| `06_missing_category_classifier_fills_it.json` | No category given, description "Wireless network keeps dropping" | Classifier (M7) fills in NETWORK; relocate to ROOM_B |
| `07_short_notice_booking_in_30_min.json` | Display fails; investor pitch starts in 30 min | Relocate; the short-notice penalty is included in every move |
| `08_rooms_already_booked.json` | Camera fault; ROOM_B clashes 15:00–17:00; ROOM_E is free from 14:00 (back-to-back); ROOM_I lacks equipment | ROOM_B rejected as busy, ROOM_E allowed; waiting is cheapest (86 % ready) |
| `09_error_end_before_start.json` | Booking ends before it starts | Input error `INVALID_BOOKING_TIME` (HTTP 400) |

Copy any file and change its values to try your own situation. Keep `booking.room_id` equal to
`ticket.room_id`, and include the faulted room in `facilities` so its floor is known.
