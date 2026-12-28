// Demo content: what a fresh installation shows (events, machines and rooms, resources), so the site isn't empty.
// Used by the development seed (after it wipes the database) and by `npm run demo:content` on a live database,
// where it only ADDS what is missing: it never deletes or changes anything, and running it twice adds nothing.
import { guessFaultType, resourceSchema, type FaultType } from "@makershub/shared";
import { escapeRegex } from "../src/lib/regex.js";
import { EventModel } from "../src/modules/events/event.model.js";
import { InventoryModel } from "../src/modules/inventory/inventory.model.js";
import { ResourceModel } from "../src/modules/resources/resource.model.js";

// Upcoming, published events, dated relative to today so the site always has something to show.
const daysFromNow = (days: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date;
};
export const demoEvents = () => {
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
export const demoInventory = [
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
export const sampleMentors = [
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

// Equipment that sits inside the rooms, so a fault in it puts the room's bookings at risk.
export const demoRoomEquipment: Array<{ name: string; room: string; equipmentType: FaultType; description: string }> = [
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

// A few real starting resources: two official government programmes and two of the centre's own guides.
export const demoResources = [
  {
    title: "Startup India: getting DPIIT recognition",
    shortDescription:
      "How to get your startup recognised by DPIIT under Startup India, and what the recognition gives you.",
    category: "Government Schemes & Grants",
    type: "External Link",
    externalUrl: "https://www.startupindia.gov.in/",
    organization: "Government of India (DPIIT)",
    tags: ["startup india", "dpiit", "recognition"],
    featured: true,
    description: `## What it is
Startup India is the Government of India's programme for startups, run by the Department for Promotion of Industry and Internal Trade (DPIIT). A recognised startup can use its benefits.

## Who can apply
- A private limited company, a registered partnership firm or an LLP
- Usually up to 10 years from incorporation, with turnover under the limit set in the current rules
- Working on innovation or improving a product, service or process

## What recognition gives you
- Access to the tax benefits and funding schemes for recognised startups (some need a separate approval)
- Easier compliance through self-certification under several labour and environmental laws
- Faster patent examination and lower patent fees
- Relaxed conditions in some public procurement

## How to apply
Register on the Startup India portal and fill in the recognition form with your company details and a short note on your innovation. The incubation centre can help you with the write-up.

Always check the portal for the current eligibility rules before applying.`,
  },
  {
    title: "Udyam registration for MSMEs",
    shortDescription: "The free, online registration that gives a micro, small or medium enterprise its Udyam number.",
    category: "Government Schemes & Grants",
    type: "External Link",
    externalUrl: "https://udyamregistration.gov.in/",
    organization: "Ministry of MSME, Government of India",
    tags: ["msme", "udyam", "registration"],
    featured: true,
    description: `## What it is
Udyam registration is how a business is recognised as a micro, small or medium enterprise (MSME) by the Ministry of MSME. It is free and done online, based on Aadhaar, and gives you a permanent Udyam registration number.

## Why it matters
- Many government schemes, subsidies and priority-sector loans for MSMEs ask for it
- It is the number we ask for when you connect your business with the CMRIT incubation centre

## How to register
Register on the official Udyam portal with the owner's Aadhaar and the business's PAN and GST details. Use only the official government site: registration is free, so avoid agents who charge for it.`,
  },
  {
    title: "How to build a pitch deck",
    shortDescription: "A simple ten-slide structure for presenting your startup to mentors, juries and investors.",
    category: "Guides & Documents",
    type: "Guide",
    organization: "CMRIT Incubation Centre",
    tags: ["pitch deck", "fundraising", "presentation"],
    description: `## Keep it short
Ten slides, one idea per slide, and a story that a stranger can follow in five minutes.

## The ten slides
- **Problem:** who has the problem, and how painful it is
- **Solution:** what you built, in one sentence and one picture
- **Why now:** what changed that makes this possible today
- **Market:** who your customers are and how many there are
- **Product:** a screenshot, photo or short demo
- **Traction:** users, pilots, revenue, letters of intent; real numbers
- **Business model:** who pays, how much, and how often
- **Competition:** the alternatives today, and why you are better
- **Team:** why you are the people to do this
- **Ask:** what you need (funding, mentors, lab access) and what you will do with it

## Before you present
Practise out loud, time yourself, and test the deck on someone outside your team. Book a slot with your mentor for feedback.`,
  },
  {
    title: "Booking the makerspace: a quick guide",
    shortDescription: "How to book machines and rooms, the opening hours, and what to do if something breaks.",
    category: "Makerspace Resources",
    type: "Guide",
    organization: "CMRIT Incubation Centre",
    tags: ["makerspace", "booking", "machines"],
    description: `## Booking a slot
Log in, open **Book a slot**, choose the machine or room and pick free time slots. You can book up to 7 days ahead during opening hours. Your bookings appear in your dashboard, where you can also cancel them.

## Booking a room
Say what the room is for, how many people are coming and what you need (projector, display). The centre uses this to keep your booking safe if something breaks.

## If something isn't working
Use **Report an issue**, choose the item and say whether it can still be used. If a fault affects your booking, the centre will offer you another room, machine or time.

## Good practice
Arrive on time, leave the machine clean, and tell the lab staff if you are unsure how to use something.`,
  },
];

type Log = (line: string) => void;

// Adds whatever demo content is missing. Returns what was (or, in a dry run, would be) added.
export async function addDemoContent({ apply, log }: { apply: boolean; log: Log }) {
  const added = { events: 0, inventory: 0, roomEquipment: 0, resources: 0 };

  for (const event of demoEvents()) {
    if (await EventModel.exists({ slug: event.slug })) continue;
    added.events += 1;
    log(`event: ${event.title}`);
    if (apply) await EventModel.insertMany([event]);
  }

  for (const item of demoInventory) {
    const name = new RegExp(`^${escapeRegex(item.name)}$`, "i");
    if (await InventoryModel.exists({ name })) continue;
    added.inventory += 1;
    log(`inventory: ${item.name}`);
    if (apply) await InventoryModel.insertMany([{ ...item, equipmentType: guessFaultType(item.name, item.category) }]);
  }

  for (const item of demoRoomEquipment) {
    const room = await InventoryModel.findOne({ name: item.room });
    if (!room && apply) continue;
    if (room && (await InventoryModel.exists({ name: item.name, parentId: room._id }))) continue;
    added.roomEquipment += 1;
    log(`equipment: ${item.name} in ${item.room}`);
    if (apply && room) {
      await InventoryModel.create({
        name: item.name,
        category: "AV equipment",
        location: item.room,
        quantity: 1,
        parentId: room._id,
        equipmentType: item.equipmentType,
        description: item.description,
      });
    }
  }

  for (const resource of demoResources) {
    if (await ResourceModel.exists({ title: resource.title })) continue;
    added.resources += 1;
    log(`resource: ${resource.title}`);
    if (apply) await ResourceModel.create(resourceSchema.parse({ ...resource, status: "Published" }));
  }

  return added;
}
