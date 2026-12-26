// Phase 3.5-3.7: converts events and MSME records, and lists the faculty startups on the feed.
//
//   Dry run (default, changes nothing):  npm run migrate:004 --workspace @makershub/api
//   Apply:                               npm run migrate:004 --workspace @makershub/api -- --apply
//
// Safe to run more than once: documents already in the new shape are skipped.
// Run it right after the Phase 3.5 API goes live, against a copy of the
// production database first. See docs/deployment.md.
import mongoose from "mongoose";
import { config } from "../../src/config/env.js";
import { connectDatabase } from "../../src/db/connect.js";
import { migratePhase35 } from "../../src/db/phase35-migration.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  console.log(`${apply ? "APPLYING" : "DRY RUN"} on database "${mongoose.connection.name}"`);
  const counts = await migratePhase35(mongoose.connection.db!, { apply, log: console.log });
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
