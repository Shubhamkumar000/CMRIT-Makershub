// DEVELOPMENT ONLY: deletes every user, event, inventory item and mentor, then inserts sample data.
// Usage: npm run seed --workspace @makershub/api [-- --allow-remote]
import { guessFaultType, type FaultType } from "@makershub/shared";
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

// Upcoming, published events, dated relative to today so the site always has something to show.
const daysFromNow = (days: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date;
};
const sampleEvents = () => {
  const events = [
    {
      slug: "icni-conference",
      title: "ICNI Conference",
      type: "Talk",
      summary: "Networking and poster sessions",
      startsAt: daysFromNow(10, 9),
      endsAt: daysFromNow(10, 18),
      venue: "Main Auditorium",
    },
    {
      slug: "hackathon-build-the-future",
      title: "Hackathon: Build the Future",
      type: "Hackathon",
      summary: "24-hour maker challenge",
      startsAt: daysFromNow(20, 10),
      endsAt: daysFromNow(21, 10),
      venue: "Makerspace Lab",
    },
    {
      slug: "iot-workshop-series",
      title: "IoT Workshop Series",
      type: "Workshop",
      summary: "Hands-on with sensors and microcontrollers",
      startsAt: daysFromNow(30, 14),
      endsAt: daysFromNow(30, 17),
      venue: "Electronics Lab",
    },
  ];
  return events.map((event) => ({ ...event, mode: "in_person", status: "published", publishedAt: new Date() }));
};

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
    kind: "room",
    seats: 40,
    floor: 1,
    quantity: 1,
    bookable: true,
    pricePerHour: 200,
    description: "Projector and whiteboard",
  },
  {
    name: "Meeting Room B",
    category: "Rooms",
    location: "Incubation centre, 1st floor",
    kind: "room",
    seats: 12,
    floor: 1,
    quantity: 1,
    bookable: true,
    pricePerHour: 100,
    description: "Wall display for small team meetings",
  },
  {
    name: "Board Room",
    category: "Rooms",
    location: "Incubation centre, 2nd floor",
    kind: "room",
    seats: 24,
    floor: 2,
    quantity: 1,
    bookable: true,
    pricePerHour: 250,
    description: "Projector and video conferencing",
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
  await EventModel.insertMany(sampleEvents());
  await InventoryModel.insertMany(
    sampleInventory.map((item) => ({ ...item, equipmentType: guessFaultType(item.name, item.category) })),
  );
  // Equipment that sits inside the rooms, so a fault in it puts the room's bookings at risk.
  const roomEquipment: Array<{ name: string; room: string; equipmentType: FaultType; description: string }> = [
    { name: "Projector", room: "Seminar Room A", equipmentType: "PROJECTOR", description: "Ceiling projector" },
    { name: "Wall display", room: "Meeting Room B", equipmentType: "DISPLAY", description: "55-inch screen" },
    { name: "Projector", room: "Board Room", equipmentType: "PROJECTOR", description: "Ceiling projector" },
    {
      name: "Video conference kit",
      room: "Board Room",
      equipmentType: "VIDEO_CONFERENCE",
      description: "Camera and speakerphone",
    },
  ];
  for (const item of roomEquipment) {
    const room = await InventoryModel.findOne({ name: item.room });
    await InventoryModel.create({
      name: item.name,
      category: "AV equipment",
      location: item.room,
      quantity: 1,
      parentId: room!._id,
      equipmentType: item.equipmentType,
      description: item.description,
    });
  }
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
