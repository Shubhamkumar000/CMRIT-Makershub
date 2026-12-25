// DEVELOPMENT ONLY: deletes every user, event and inventory item, then inserts sample data.
// Usage: npm run seed --workspace @makershub/api [-- --allow-remote]
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDatabase } from "../src/db/connect.js";
import { EventModel } from "../src/modules/events/event.model.js";
import { InventoryModel } from "../src/modules/inventory/inventory.model.js";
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
      '❌ Refusing to seed: NODE_ENV is "production". This script deletes all users, events and inventory.',
    );
    process.exit(1);
  }
  const hosts = getMongoHosts(config.mongodbUri);
  if (!hosts.every((host) => LOCAL_HOSTS.has(host)) && !process.argv.includes("--allow-remote")) {
    console.error(`❌ Refusing to seed a non-local database (${hosts.join(", ")}).`);
    console.error("   This script deletes all users, events and inventory.");
    console.error("   If this really is a disposable database, re-run with: npm run seed -- --allow-remote");
    process.exit(1);
  }
}

const sampleEvents = [
  {
    title: "ICNI Conference 2026",
    description: "Networking + poster sessions",
    date: "Aug 18 2026",
    time: "09:00 AM - 06:00 PM",
    venue: "Main Auditorium",
  },
  {
    title: "Hackathon: Build the Future",
    description: "24-hour maker challenge",
    date: "Sep 5 2026",
    time: "10:00 AM - 10:00 AM",
    venue: "Makerspace Lab",
  },
  {
    title: "IoT Workshop Series",
    description: "Hands-on with sensors & microcontrollers",
    date: "Oct 12 2026",
    time: "02:00 PM - 05:00 PM",
    venue: "Electronics Lab",
  },
];

const sampleInventory = [
  {
    name: "Creality Ender 3 - 3D Printer",
    description: "FDM 3D printer for PLA/ABS prototyping",
    fee: 150,
    cmritFee: 50,
    quantity: 3,
    available: 3,
    category: "3d-printing",
  },
  {
    name: "Prusa i3 MK3S+",
    description: "High-precision FDM 3D printer",
    fee: 200,
    cmritFee: 75,
    quantity: 2,
    available: 2,
    category: "3d-printing",
  },
  {
    name: "Laser Cutter - 60W CO2",
    description: "For cutting wood, acrylic, and engraving",
    fee: 250,
    cmritFee: 100,
    quantity: 1,
    available: 1,
    category: "laser-cutting",
  },
  {
    name: "CNC Milling Machine",
    description: "3-axis CNC for precision machining",
    fee: 300,
    cmritFee: 120,
    quantity: 1,
    available: 1,
    category: "cnc",
  },
  {
    name: "Soldering Station",
    description: "Temperature-controlled soldering for PCB work",
    fee: 50,
    cmritFee: 20,
    quantity: 5,
    available: 5,
    category: "electronics",
  },
  {
    name: "Digital Oscilloscope",
    description: "4-channel oscilloscope for signal analysis",
    fee: 100,
    cmritFee: 40,
    quantity: 3,
    available: 3,
    category: "electronics",
  },
  {
    name: "Resin 3D Printer",
    description: "High-detail SLA printer for fine prototypes",
    fee: 200,
    cmritFee: 80,
    quantity: 2,
    available: 2,
    category: "3d-printing",
  },
  {
    name: "Arduino Starter Kit",
    description: "Microcontroller kit with sensors & modules",
    fee: 30,
    cmritFee: 10,
    quantity: 10,
    available: 10,
    category: "electronics",
  },
] as const;

async function seed() {
  assertSafeToSeed();
  await connectDatabase(config.mongodbUri, config.dnsServers);

  await Promise.all([UserModel.deleteMany({}), EventModel.deleteMany({}), InventoryModel.deleteMany({})]);
  console.log("Database cleared");

  await UserModel.create({
    name: config.admin.username || "Administrator",
    email: config.admin.email,
    password: await bcrypt.hash(config.admin.password, 10),
    accountType: "admin",
    emailVerified: true,
  });
  await EventModel.insertMany(sampleEvents);
  await InventoryModel.insertMany(sampleInventory);
  console.log("Seeded admin user, events and inventory");
}

seed()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Seeding failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
