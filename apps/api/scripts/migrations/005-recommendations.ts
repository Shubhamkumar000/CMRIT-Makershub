// Phase 4: prepares the catalogue and tickets for the recommendation engine (rooms, equipment types, fault types).
//
//   Dry run (default, changes nothing):  npm run migrate:005 --workspace @makershub/api
//   Apply:                               npm run migrate:005 --workspace @makershub/api -- --apply
//
// Safe to run more than once. Afterwards, give every room its seats and floor in Admin → Inventory.
import mongoose from "mongoose";
import { config } from "../../src/config/env.js";
import { connectDatabase } from "../../src/db/connect.js";
import { migratePhase4 } from "../../src/db/phase4-migration.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  console.log(`${apply ? "APPLYING" : "DRY RUN"} on database "${mongoose.connection.name}"`);
  const counts = await migratePhase4(mongoose.connection.db!, { apply, log: console.log });
  console.log({ ...counts, roomsNeedingSeats: counts.roomsNeedingSeats.length });
  if (!apply) console.log("Nothing was changed. Run again with --apply to convert.");
}

run()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Migration failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
