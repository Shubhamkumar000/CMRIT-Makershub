// Phase 3.5–3.7 data migration (run by scripts/migrations/004-events-msme.ts):
// - events with free-text dates get real start/end times (or become drafts when the text can't be read);
// - older MSME records become onboarded businesses (or requests to connect, when still under review);
// - older support requests move to the new shape;
// - the five faculty startups that the old Faculty Startups page listed in its code become real startups on the feed.
// Kept here, not in the script, so it can be tested.
import { randomBytes } from "node:crypto";
import { ObjectId, type Db, type Document } from "mongodb";

type Log = (...args: unknown[]) => void;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48)
    .replace(/^-|-$/g, "") || "item";

// "Oct 12 2026" + "02:00 PM - 05:00 PM" → start and end (India time). Null when the text can't be read.
export function parseOldEventTimes(dateText: string, timeText: string): { startsAt: Date; endsAt: Date } | null {
  const day = new Date(`${dateText} 00:00:00 GMT+0530`);
  if (Number.isNaN(day.getTime())) return null;
  const times = [...timeText.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/gi)].map((m) => {
    let hours = Number(m[1]);
    const minutes = Number(m[2] ?? 0);
    const period = m[3]?.toLowerCase();
    if (period === "pm" && hours < 12) hours += 12;
    if (period === "am" && hours === 12) hours = 0;
    return hours * 60 + minutes;
  });
  const [start = 10 * 60, end] = times.filter((t) => t >= 0 && t < 24 * 60);
  const startsAt = new Date(day.getTime() + start * 60_000);
  const endsAt = new Date(day.getTime() + (end !== undefined && end > start ? end : start + 120) * 60_000);
  return { startsAt, endsAt };
}

const ORG_TYPES: Record<string, string> = {
  Proprietorship: "Proprietorship",
  Partnership: "Partnership",
  LLP: "LLP",
  "Private Limited": "Private Limited Company",
  Other: "Other",
};
const SUPPORT_STATUS: Record<string, string> = {
  Requested: "requested",
  "Under Review": "requested",
  Assigned: "approved",
  "In Progress": "in_progress",
  Completed: "completed",
};
const SUPPORT_CATEGORIES = new Set([
  "Lab & equipment access",
  "Technical expertise",
  "Student interns & projects",
  "Mentorship",
  "Funding & government schemes",
  "Industry connections",
  "IP & compliance",
  "Other",
]);
const OLD_SUPPORT_CATEGORY: Record<string, string> = {
  "Infrastructure / Lab Access": "Lab & equipment access",
  "Technical Support": "Technical expertise",
  "Student Interns": "Student interns & projects",
  Mentorship: "Mentorship",
  "Funding & Government Schemes": "Funding & government schemes",
  "Industry Connect": "Industry connections",
  "IP & Compliance": "IP & compliance",
};
const supportCategoryOf = (value: unknown) => {
  const v = str(value);
  return SUPPORT_CATEGORIES.has(v) ? v : (OLD_SUPPORT_CATEGORY[v] ?? "Other");
};

// The startups the old Faculty Startups page listed in its code (public information it already showed).
export const LISTED_FACULTY_STARTUPS = [
  {
    name: "Space Tech Orbital Pvt Ltd",
    founders: ["Mr. Ashutosh Srivatsav"],
    sector: "Aerospace",
    stage: "Scaling",
    tagline: "Orbital space research, nanosatellite systems and launch support",
    about: "Space Tech Orbital provides orbital space research, nanosatellite systems and launcher assistance.",
    legal: "Private Limited Company",
    location: "HRBR Layout, Kalyan Nagar, Bengaluru",
  },
  {
    name: "Tech Force",
    founders: ["Mr. P. Velraj Kumar"],
    sector: "Defence",
    stage: "Live",
    tagline: "Hardware components for defence equipment",
    about: "Tech Force builds hardware defence components for regional and central defence equipment.",
    legal: "Partnership",
    location: "CMRIT, ITPL Road, Kundalahalli, Bengaluru",
  },
  {
    name: "Agriharaa",
    founders: ["Mrs. Preeti Jacob"],
    sector: "Agriculture",
    stage: "Prototype",
    tagline: "Smart IoT sensors for better crop yield and water use",
    about:
      "Agriharaa makes smart IoT agricultural monitoring sensors that help farmers optimise crop yield and water usage.",
    legal: "Proprietorship",
    location: "B Narayanapura, Bengaluru",
  },
  {
    name: "REVOL2ROBO",
    founders: ["Mr. Sumit Kumar", "Dr. Viji"],
    sector: "Robotics",
    stage: "MVP",
    tagline: "Robotics automation kits for schools",
    about: "REVOL2ROBO builds robotics automation kits for elementary education and schools.",
    legal: "Micro enterprise",
    location: "CMRIT, ITPL Road, Bengaluru",
  },
  {
    name: "Rayanam Learning Solutions",
    founders: ["Mrs. Gomathi T"],
    sector: "EdTech",
    stage: "Live",
    tagline: "E-learning courseware for engineering students",
    about: "Rayanam Learning Solutions creates e-learning courseware and customised modules for engineering students.",
    legal: "Micro enterprise",
    location: "CMRIT, ITPL Road, Bengaluru",
  },
];

export async function migratePhase35(db: Db, { apply, log }: { apply: boolean; log: Log }) {
  const counts = {
    events: 0,
    eventsAsDrafts: 0,
    businesses: 0,
    msmeRequests: 0,
    supportRequests: 0,
    listedStartups: 0,
  };
  const at = new Date();

  // --- Events ---
  for await (const doc of db.collection("events").find({ startsAt: { $exists: false } })) {
    counts.events += 1;
    const times = parseOldEventTimes(str(doc.date), str(doc.time));
    if (!times) counts.eventsAsDrafts += 1;
    let slug = slugify(str(doc.title) || "event");
    if (await db.collection("events").findOne({ slug })) slug = `${slug}-${randomBytes(2).toString("hex")}`;
    log(`event "${doc.title}": ${times ? times.startsAt.toISOString() : "date not readable → draft"}`);
    if (!apply) continue;
    await db.collection("events").updateOne(
      { _id: doc._id },
      {
        $set: {
          slug,
          type: "Other",
          summary: str(doc.description).slice(0, 240),
          description: str(doc.description),
          posterUrl: str(doc.image),
          photos: [],
          startsAt: times?.startsAt ?? doc.createdAt ?? at,
          endsAt: times?.endsAt ?? doc.createdAt ?? at,
          mode: "in_person",
          venue: str(doc.venue),
          prizes: "",
          eligibility: "",
          teamSize: "",
          contactName: str(doc.organizer),
          contactInfo: "",
          registrationUrl: "",
          registrationDeadline: null,
          results: "",
          status: times ? "published" : "draft",
          publishedAt: times ? (doc.createdAt ?? at) : null,
          archivedAt: null,
        },
        $unset: { date: "", time: "", image: "", organizer: "", maxAttendees: "", currentAttendees: "" },
      },
    );
  }

  // --- MSME records ---
  // The older model's unique index on referenceId would reject converted records (the field is removed).
  if (apply) {
    const indexes = await db
      .collection("msmes")
      .indexes()
      .catch(() => []);
    if (indexes.some((index) => index.name === "referenceId_1"))
      await db.collection("msmes").dropIndex("referenceId_1");
  }
  for await (const doc of db.collection("msmes").find({ founderName: { $exists: true } })) {
    const fields = {
      businessName: str(doc.businessName),
      udyamNumber: str(doc.udyamNumber).toUpperCase(),
      organisationType: ORG_TYPES[str(doc.businessType)] ?? "Other",
      enterpriseCategory: null,
      majorActivity: null,
      industry: str(doc.sector),
      yearEstablished: doc.registrationDate instanceof Date ? doc.registrationDate.getFullYear() : null,
      employees: null,
      turnover: null,
      gstin: "",
      website: "",
      city: "",
      state: "",
      address: "",
      productsServices: str(doc.productService),
      description: str(doc.description),
      contactName: str(doc.founderName),
      designation: "Founder",
      email: str(doc.email).toLowerCase(),
      phone: str(doc.phone),
    };
    if (doc.status === "Under Review") {
      // Not onboarded yet: becomes a request to connect (keeps the account it was sent from).
      counts.msmeRequests += 1;
      log(`MSME "${fields.businessName}": under review → request to connect`);
      if (!apply) continue;
      // Keyed on the reference, so a run that stopped between these two steps can simply be run again.
      const reference = str(doc.referenceId) || `MSME-LEGACY-${String(doc._id).slice(-6)}`;
      await db.collection("msmeapplications").updateOne(
        { reference },
        {
          $setOnInsert: {
            ...fields,
            reference,
            supportOptions: (Array.isArray(doc.supportRequired) ? doc.supportRequired : []).map(supportCategoryOf),
            supportDetails: str(doc.supportDescription),
            howHeard: "",
            status: "new",
            events: [{ at: doc.createdAt ?? at, action: "submitted", by: fields.contactName, message: "", note: "" }],
            businessId: null,
            inviteTokenHash: null,
            inviteSentAt: null,
            inviteExpiresAt: null,
            inviteAcceptedAt: null,
            userId: doc.userId ?? null,
            createdAt: doc.createdAt ?? at,
            updatedAt: at,
            __v: 0,
          },
        },
        { upsert: true },
      );
      await db.collection("msmes").deleteOne({ _id: doc._id });
      continue;
    }
    counts.businesses += 1;
    const status = doc.status === "On Hold" ? "paused" : doc.status === "Completed" ? "closed" : "active";
    log(`MSME "${fields.businessName}": ${doc.status} → business (${status})`);
    if (!apply) continue;
    await db.collection("msmes").updateOne(
      { _id: doc._id },
      {
        $set: {
          ...fields,
          reference: str(doc.referenceId) || `MSME-LEGACY-${String(doc._id).slice(-6)}`,
          status,
          applicationId: null,
          ownerId: doc.userId ?? null,
          adminNotes: str(doc.supportDescription)
            ? `Support asked when onboarding: ${str(doc.supportDescription)}`
            : "",
          onboardedAt: doc.createdAt ?? at,
          messagesReadUpTo: { business: null, admin: null },
          lastMessageId: null,
          lastMessageSide: null,
          searchText: [fields.businessName, fields.udyamNumber, fields.contactName, fields.email]
            .join(" ")
            .toLowerCase(),
        },
        $unset: {
          userId: "",
          founderName: "",
          businessType: "",
          businessStage: "",
          registrationDate: "",
          supportRequired: "",
          supportDescription: "",
          documents: "",
          productService: "",
          sector: "",
          referenceId: "",
        },
      },
    );
  }

  // --- Support requests ---
  for await (const doc of db.collection("supportrequests").find({ msmeId: { $exists: true } })) {
    counts.supportRequests += 1;
    if (!apply) continue;
    const category = supportCategoryOf(doc.category);
    await db.collection("supportrequests").updateOne(
      { _id: doc._id },
      {
        $set: {
          businessId: doc.msmeId,
          category,
          title: str(doc.category) || category,
          description: [
            str(doc.description),
            str(doc.expectedTimeline) && `Expected timeline: ${str(doc.expectedTimeline)}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
          neededBy: "",
          status: SUPPORT_STATUS[str(doc.status)] ?? "requested",
          provided: "",
          history: (Array.isArray(doc.updates) ? doc.updates : []).map((u: Document) => ({
            at: u.date instanceof Date ? u.date : at,
            status: SUPPORT_STATUS[str(u.status)] ?? null,
            by: "Incubation centre",
            message: str(u.note),
          })),
          comments: str(doc.adminNotes)
            ? [
                {
                  _id: new ObjectId(),
                  authorName: "Incubation centre",
                  role: "admin",
                  body: str(doc.adminNotes),
                  createdAt: at,
                  updatedAt: at,
                },
              ]
            : [],
        },
        $unset: { msmeId: "", expectedTimeline: "", updates: "", adminNotes: "", completedAt: "", documents: "" },
      },
    );
  }

  // --- The listed faculty startups ---
  for (const s of LISTED_FACULTY_STARTUPS) {
    const exists = await db
      .collection("startups")
      .findOne({ "profile.name": { $regex: `^${s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } });
    if (exists) continue;
    counts.listedStartups += 1;
    log(`startup "${s.name}": added to the feed (Faculty · CMRIT)`);
    if (!apply) continue;
    let slug = slugify(s.name);
    if (await db.collection("startups").findOne({ slug })) slug = `${slug}-${randomBytes(2).toString("hex")}`;
    await db.collection("startups").insertOne({
      slug,
      source: "admin",
      status: "incubating",
      statusReason: "",
      statusChangedAt: at,
      applicationId: null,
      founderId: null,
      listedFounders: s.founders.map((name) => ({ name, kind: "faculty", institution: "" })),
      profile: {
        name: s.name,
        tagline: s.tagline,
        logo: "",
        about: s.about,
        problem: "",
        solution: "",
        stage: s.stage,
        sector: s.sector,
        foundedOn: "",
        website: "",
        links: [],
        extraSections: [{ heading: "Company details", body: `${s.legal}\n${s.location}` }],
        media: [],
      },
      feed: {
        status: "live",
        founderHidden: false,
        adminHidden: false,
        adminHiddenReason: "",
        rejectionReason: "",
        submittedAt: at,
        approvedAt: at,
        updatedAt: at,
      },
      discontinueRequest: null,
      adminNotes:
        "Listed from the older Faculty Startups page. Invite the founder from the Team tab to give them the dashboard.",
      lastWeeklyPeriod: null,
      lastMonthlyPeriod: null,
      messagesReadUpTo: { startup: null, admin: null },
      lastMessageId: null,
      lastMessageSide: null,
      incubatedAt: at,
      searchText: [s.name, s.tagline, s.sector, ...s.founders].join(" ").toLowerCase(),
      createdAt: at,
      updatedAt: at,
    });
  }
  return counts;
}
