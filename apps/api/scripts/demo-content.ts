// Adds the demo content (events, machines and rooms, resources) to a database that is missing it, e.g. production
// right after the version 2 release. Only adds: it never deletes or changes anything, and it is safe to run twice.
// Everything it adds can be edited or deleted from the admin area.
//
//   Dry run (default, changes nothing):  npm run demo:content --workspace @makershub/api
//   Apply:                               npm run demo:content --workspace @makershub/api -- --apply
import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDatabase } from "../src/db/connect.js";
import { addDemoContent } from "./demo-data.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  console.log(`${apply ? "ADDING" : "DRY RUN"} demo content on database "${mongoose.connection.name}"`);
  const added = await addDemoContent({ apply, log: (line) => console.log(`  + ${line}`) });
  console.log(added);
  if (!apply) console.log("Nothing was changed. Run again with --apply to add it.");
}

run()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Adding demo content failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
