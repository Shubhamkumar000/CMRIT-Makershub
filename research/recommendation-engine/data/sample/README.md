# Sample data — SYNTHETIC / DEMONSTRATION DATA

**Every file in this folder is synthetic.** Nothing here comes from any real organisation, facility,
ticketing system or booking system. The files are produced deterministically by

```bash
python scripts/generate_sample_data.py          # seed from config/engine.toml ([reproducibility].random_seed = 42)
```

and `tests/test_synthetic_data.py` checks that the committed files are exactly what the generator
produces.

| File | Contents |
|---|---|
| `historical_tickets.csv` | 2,000 repair tickets (Jan 2025 – Aug 2026) used to train and evaluate repair-time models. Column `data_source` = `SYNTHETIC` on every row. |
| `demo_tickets.json` | 40 tickets raised on the demo date (2026-09-24), for `python -m recommendation_engine --demo-set`. |
| `bookings.json` | 15 bookings on 2026-09-24/25 across the ten synthetic rooms. |

## How the repair times were generated

See the module docstring of `src/recommendation_engine/data/synthetic.py` for the exact process.
In short: a log-normal repair time per fault category, multiplied by subcategory, severity,
priority, technician-workload and a mild time-drift factor, plus a wait until the next working day
for many tickets raised out of hours. About 6 % of tickets are right-censored (closed without a
confirmed repair); administrative censoring at the extraction date is also implemented but affects
no tickets in the default data set.

Because the ground truth is known, these data can validate that the pipeline works; they say
nothing about how accurate any model would be on real operational data.
