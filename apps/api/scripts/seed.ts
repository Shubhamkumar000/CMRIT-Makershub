// DEVELOPMENT ONLY: deletes every user, event, inventory item and mentor, then inserts sample data.
// Usage: npm run seed --workspace @makershub/api [-- --allow-remote]
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { config } from "../src/config/env.js";
import { connectDatabase } from "../src/db/connect.js";
import { EventModel } from "../src/modules/events/event.model.js";
import { InventoryModel } from "../src/modules/inventory/inventory.model.js";
import { MentorModel } from "../src/modules/mentors/mentor.model.js";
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

// Bookable machines and spaces, and fixtures that can only be reported. Projectors sit inside the seminar room.
const sampleInventory = [
  {
    name: "Creality Ender 3 - 3D Printer",
    category: "3D printing",
    location: "Fabrication lab",
    quantity: 3,
    bookable: true,
    pricePerHour: 150,
    description: "FDM 3D printer for PLA/ABS prototyping",
  },
  {
    name: "Resin 3D Printer",
    category: "3D printing",
    location: "Fabrication lab",
    quantity: 2,
    bookable: true,
    pricePerHour: 200,
    description: "High-detail SLA printer for fine prototypes",
  },
  {
    name: "Laser Cutter - 60W CO2",
    category: "Laser cutting",
    location: "Fabrication lab",
    quantity: 1,
    bookable: true,
    pricePerHour: 250,
    description: "For cutting wood, acrylic, and engraving",
  },
  {
    name: "CNC Milling Machine",
    category: "CNC",
    location: "Workshop",
    quantity: 1,
    bookable: true,
    pricePerHour: 300,
    description: "3-axis CNC for precision machining",
  },
  {
    name: "Soldering Station",
    category: "Electronics",
    location: "Electronics lab",
    quantity: 5,
    bookable: true,
    pricePerHour: 50,
    description: "Temperature-controlled soldering for PCB work",
  },
  {
    name: "Digital Oscilloscope",
    category: "Electronics",
    location: "Electronics lab",
    quantity: 3,
    bookable: true,
    pricePerHour: 100,
    description: "4-channel oscilloscope for signal analysis",
  },
  {
    name: "Workstation PC",
    category: "Computers",
    location: "Design studio",
    quantity: 10,
    bookable: true,
    pricePerHour: 40,
    description: "CAD and simulation workstation",
  },
  {
    name: "Seminar Room A",
    category: "Rooms",
    location: "Incubation centre, 1st floor",
    quantity: 1,
    bookable: true,
    pricePerHour: 200,
    description: "40 seats, projector, whiteboard",
  },
  {
    name: "Office chair",
    category: "Furniture",
    location: "Incubation centre",
    quantity: 60,
    bookable: false,
    pricePerHour: null,
    description: "",
  },
  {
    name: "Wi-Fi",
    category: "Facilities",
    location: "Whole building",
    quantity: 1,
    bookable: false,
    pricePerHour: null,
    description: "",
  },
  {
    name: "Air conditioning",
    category: "Facilities",
    location: "Incubation centre",
    quantity: 8,
    bookable: false,
    pricePerHour: null,
    description: "",
  },
];

// Sample faculty mentors (fictional), so startups see suggestions in development.
const sampleMentors = [
  {
    name: "Dr. Kavya Iyer",
    email: "kavya.iyer@cmrit.ac.in",
    designation: "Associate Professor",
    department: "ECE",
    expertise: ["IoT", "Embedded systems", "Agritech"],
    bio: "Works on low-power sensor networks for agriculture and smart homes.",
    pastWork: "Led a state-funded project on soil moisture sensing for small farms.",
  },
  {
    name: "Prof. Arjun Menon",
    email: "arjun.menon@cmrit.ac.in",
    designation: "Professor",
    department: "CSE",
    expertise: ["AI / ML", "Data science", "Healthtech"],
    bio: "Machine learning for medical imaging and clinical decision support.",
    pastWork: "Co-founded a health analytics startup; 20+ papers on medical AI.",
  },
  {
    name: "Dr. Shalini Rao",
    email: "shalini.rao@cmrit.ac.in",
    designation: "Assistant Professor",
    department: "MBA",
    expertise: ["Marketing & sales", "Finance & fundraising", "Product management"],
    bio: "Helps early-stage teams find customers and prepare for investors.",
    pastWork: "Ten years in product marketing before academia.",
  },
];

async function seed() {
  assertSafeToSeed();
  await connectDatabase(config.mongodbUri, config.dnsServers);

  await Promise.all([
    UserModel.deleteMany({}),
    EventModel.deleteMany({}),
    InventoryModel.deleteMany({}),
    MentorModel.deleteMany({}),
  ]);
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
  const room = await InventoryModel.findOne({ name: "Seminar Room A" });
  await InventoryModel.create({
    name: "Projector",
    category: "AV equipment",
    location: "Seminar Room A",
    quantity: 1,
    parentId: room!._id,
    description: "Ceiling projector",
  });
  await MentorModel.insertMany(sampleMentors);
  console.log("Seeded admin user, events, inventory and mentors");
}

seed()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Seeding failed:", error);
    await mongoose.disconnect();
    process.exit(1);
  });
