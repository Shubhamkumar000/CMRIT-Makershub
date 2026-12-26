// Phase 3.4: converts startup applications to the new shape and creates startups for those already incubated or published.
//
//   Dry run (default, changes nothing):  npm run migrate:003 --workspace @makershub/api
//   Apply:                               npm run migrate:003 --workspace @makershub/api -- --apply
//
// Safe to run more than once: documents already in the new shape are skipped.
// Run it right after the Phase 3.4 API goes live, against a copy of the
// production database first. See docs/deployment.md.
import mongoose from "mongoose";
import { config } from "../../src/config/env.js";
import { connectDatabase } from "../../src/db/connect.js";
import { migrateStartups } from "../../src/db/startups-migration.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  console.log(`${apply ? "APPLYING" : "DRY RUN"} on database "${mongoose.connection.name}"`);
  const counts = await migrateStartups(mongoose.connection.db!, { apply, log: console.log });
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
