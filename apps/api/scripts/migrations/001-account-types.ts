// Phase 2: upgrades existing users to account types, roles, status and search text.
//
//   Dry run (default, changes nothing):  npm run migrate:001 --workspace @makershub/api
//   Apply:                               npm run migrate:001 --workspace @makershub/api -- --apply
//
// Safe to run more than once. Keeps the deprecated `role` field (removed by a later cleanup migration),
// so the previous version of the API keeps working if a deploy has to be rolled back.
// Run it against a copy of the production database first (see docs/deployment.md).
import type { AnyBulkWriteOperation, Document } from "mongodb";
import mongoose from "mongoose";
import { config } from "../../src/config/env.js";
import { connectDatabase } from "../../src/db/connect.js";
import { planAccountUpgrade, type LegacyUserDoc } from "../../src/modules/users/account-migration.js";

const apply = process.argv.includes("--apply");

async function run() {
  await connectDatabase(config.mongodbUri, config.dnsServers);
  const users = mongoose.connection.db!.collection("users");
  console.log(`${apply ? "APPLYING" : "DRY RUN"} on database "${mongoose.connection.name}"`);

  const counts = { scanned: 0, changed: 0, admins: 0, msmeRoles: 0, needProfile: 0 };
  const operations: AnyBulkWriteOperation<Document>[] = [];

  for await (const doc of users.find({})) {
    counts.scanned += 1;
    if (!doc.accountType && doc.role !== "admin") counts.needProfile += 1;
    const plan = planAccountUpgrade(doc as LegacyUserDoc);
    if (!plan) continue;

    counts.changed += 1;
    if (plan.accountType === "admin") counts.admins += 1;
    if (Array.isArray(plan.roles) && plan.roles.includes("msme")) counts.msmeRoles += 1;
    operations.push({ updateOne: { filter: { _id: doc._id }, update: { $set: plan } } });
  }

  if (apply && operations.length > 0) {
    const result = await users.bulkWrite(operations, { ordered: false });
    console.log(`Updated ${result.modifiedCount} users.`);
  }
  console.log(counts);
  console.log("needProfile = accounts that will be asked to complete their profile at their next login.");
}

run()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Migration failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
