// DEVELOPMENT ONLY: deletes every user, event, inventory item and mentor, then inserts sample data.
// Usage: npm run seed --workspace @makershub/api [-- --allow-remote]
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDatabase } from "../src/db/connect.js";
import { EventModel } from "../src/modules/events/event.model.js";
import { InventoryModel } from "../src/modules/inventory/inventory.model.js";
import { MentorModel } from "../src/modules/mentors/mentor.model.js";
import { ResourceModel } from "../src/modules/resources/resource.model.js";
import { addDemoContent, sampleMentors } from "./demo-data.js";
import { UserModel } from "../src/modules/users/user.model.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

// Host list from a MongoDB connection string, without credentials.
export const getMongoHosts = (uri: string) => {
  const authority = uri.replace(/^mongodb(\+srv)?:\/\//, "").split(/[/?]/)[0] ?? "";
  const hostPart = authority.includes("@") ? authority.slice(authority.lastIndexOf("@") + 1) : authority;
  return hostPart.split(",").map((host) => host.replace(/:\d+$/, ""));
};

function assertSafeToSeed() {
  if (config.isProduction) {
    console.error(
      '❌ Refusing to seed: NODE_ENV is "production". This script deletes all users, events, inventory and mentors.',
    );
    process.exit(1);
  }
  const hosts = getMongoHosts(config.mongodbUri);
  if (!hosts.every((host) => LOCAL_HOSTS.has(host)) && !process.argv.includes("--allow-remote")) {
    console.error(`❌ Refusing to seed a non-local database (${hosts.join(", ")}).`);
    console.error("   This script deletes all users, events, inventory and mentors.");
    console.error("   If this really is a disposable database, re-run with: npm run seed -- --allow-remote");
    process.exit(1);
  }
}

async function seed() {
  assertSafeToSeed();
  await connectDatabase(config.mongodbUri, config.dnsServers);

  await Promise.all([
    UserModel.deleteMany({}),
    EventModel.deleteMany({}),
    InventoryModel.deleteMany({}),
    MentorModel.deleteMany({}),
    ResourceModel.deleteMany({}),
  ]);
  console.log("Database cleared");

  await UserModel.create({
    name: config.admin.username || "Administrator",
    email: config.admin.email,
    password: await bcrypt.hash(config.admin.password, 10),
    accountType: "admin",
    emailVerified: true,
  });
  await addDemoContent({ apply: true, log: () => {} });
  await MentorModel.insertMany(sampleMentors);
  console.log("Seeded admin user, events, inventory, resources and mentors");
}

seed()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Seeding failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
