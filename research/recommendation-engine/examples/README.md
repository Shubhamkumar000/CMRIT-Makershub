# Example payloads — SYNTHETIC / DEMONSTRATION DATA

These JSON files reproduce the example from the specification (ticket `T001`, booking `B001`,
affected room `ROOM_A`). All rooms, bookings and tickets are synthetic.

| File | Use | Produced by |
|---|---|---|
| `sample_request.json` | Complete body for `POST /recommendations` (ticket, booking, all ten rooms with their existing reservations as `busy_intervals`, fixed `evaluation_time`) | `scripts/generate_sample_data.py` |
| `sample_ticket.json`, `sample_booking.json`, `sample_facilities.json` | The same parts on their own | `scripts/generate_sample_data.py` |
| `sample_response.json` | The engine's response to `sample_request.json` | `scripts/export_schemas.py` |
| `sample_reevaluate_request.json` / `sample_reevaluate_response.json` | Re-evaluation two hours later after ROOM_C was booked 14:00–15:00 | `scripts/export_schemas.py` |
| `sample_feedback.json` | Body for `POST /recommendations/feedback` | `scripts/export_schemas.py` |
| `sample_error.json` | A 400 error envelope | `scripts/export_schemas.py` |

Response examples reflect the model artifacts present when they were generated
(`repair_prediction.model_used` says which; these were produced with the trained LightGBM + conformal
models). Exact JSON Schemas are in `docs/schemas/`.
