// Phase 3: converts inventory, bookings, tickets and notifications to the new shapes.
//
//   Dry run (default, changes nothing):  npm run migrate:002 --workspace @makershub/api
//   Apply:                               npm run migrate:002 --workspace @makershub/api -- --apply
//
// Safe to run more than once: documents already in the new shape are skipped.
// Run it right after the Phase 3 API goes live (the previous API cannot read the new shapes), against a copy of the
// production database first. See docs/deployment.md.
import mongoose from "mongoose";
import { config } from "../../src/config/env.js";
import { connectDatabase } from "../../src/db/connect.js";
import { migrateOperations } from "../../src/db/operations-migration.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  console.log(`${apply ? "APPLYING" : "DRY RUN"} on database "${mongoose.connection.name}"`);
  const counts = await migrateOperations(mongoose.connection.db!, { apply, log: console.log });
  console.log(counts);
  if (!apply) console.log("Nothing was changed. Run again with --apply to convert.");
}

run()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Migration failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
