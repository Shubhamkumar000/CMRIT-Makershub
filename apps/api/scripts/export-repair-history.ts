// Exports the MakerSpace's repair history (one row per resolved or still-open ticket, creation-time features only)
// as CSV, to train the research model's repair-time model:
//
//   npm run export:repair-history --workspace @makershub/api -- repair-history.csv
//   cd research/recommendation-engine && python scripts/export_makershub_model.py repair-history.csv \
//       ../../apps/api/models/repair-time.json
//
// The API uses the exported model once it was trained on enough tickets (see repair-model.ts).
import { writeFileSync } from "node:fs";
import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDatabase } from "../src/db/connect.js";
import { repairHistoryRows, toCsv } from "../src/modules/recommendations/repair-history.js";

async function run() {
  const out = process.argv[2] ?? "repair-history.csv";
  await connectDatabase(config.mongodbUri, config.dnsServers);
  const rows = await repairHistoryRows();
  writeFileSync(out, toCsv(rows));
  const observed = rows.filter((r) => r.observed === 1).length;
  console.log(`Wrote ${rows.length} tickets (${observed} resolved, ${rows.length - observed} still open) to ${out}`);
}

run()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Export failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
