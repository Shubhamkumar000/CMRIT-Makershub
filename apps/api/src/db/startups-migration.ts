// Phase 3.4 data migration (run by scripts/migrations/003-startups.ts): converts applications written by the older
// form into the new shape and gives startups that were already incubated or published a Startup record, so their
// founders get a dashboard and the public pages keep them. Kept here, not in the script, so it can be tested.
import { randomBytes } from "node:crypto";
import { ObjectId, type Db, type Document } from "mongodb";

type Log = (...args: unknown[]) => void;

const OLD_STATUS: Record<string, string> = {
  Submitted: "submitted",
  "Under Review": "in_review",
  Shortlisted: "in_review",
  "Interview / Discussion": "meeting_scheduled",
  // Accepted in the older system but not incubated there: the admin incubates it to create the dashboard.
  Approved: "in_review",
  Incubated: "incubated",
  Rejected: "rejected",
  "On Hold": "on_hold",
};

const str = (value: unknown) => (typeof value === "string" ? value : "");
const PERSONAL_FIELDS = ["name", "email", "phone"];

// Old: { applicationId, user, applicantType, ventureStage, status (label), adminNotes, assignedTo, reviewHistory,
// published, publishedCategory, publicProfile, formData }.
export function planApplicationUpgrade(
  doc: Document,
): { set: Document; unset: Document; publish: Document | null } | null {
  if (doc.track !== undefined) return null;
  const track = doc.ventureStage === "startup" ? "startup" : "idea";
  const form = (doc.formData && typeof doc.formData === "object" ? doc.formData : {}) as Record<
    string,
    Record<string, unknown>
  >;
  const personal = form.founderInformation ?? form.personalInfo ?? {};
  const answers: Record<string, Record<string, unknown>> = {};
  for (const [section, values] of Object.entries(form)) {
    if (!values || typeof values !== "object") continue;
    const personalSection = section === "founderInformation" || section === "personalInfo";
    const kept = Object.fromEntries(
      Object.entries(values).filter(([key]) => !(personalSection && PERSONAL_FIELDS.includes(key))),
    );
    if (Object.keys(kept).length > 0) answers[section] = kept;
  }
  const ventureName =
    str(track === "startup" ? form.startupBasics?.name : form.ideaBasics?.title) || str(doc.publicProfile?.startupName);
  const pitch = str(track === "startup" ? form.startupBasics?.elevatorPitch : form.ideaBasics?.elevatorPitch);
  const status = OLD_STATUS[doc.status] ?? "submitted";
  const created = doc.createdAt instanceof Date ? doc.createdAt : new Date();

  const events: Document[] = (Array.isArray(doc.reviewHistory) ? doc.reviewHistory : []).map((entry: Document) => ({
    at: entry.changedAt instanceof Date ? entry.changedAt : created,
    action: entry.status === "Submitted" ? "submitted" : "status",
    status: OLD_STATUS[entry.status] ?? null,
    by: str(entry.changedBy) || "Admin",
    message: str(entry.note),
    internalNote: "",
  }));
  if (events.length === 0)
    events.push({
      at: created,
      action: "submitted",
      status: "submitted",
      by: str(personal.name) || "Applicant",
      message: "",
      internalNote: "",
    });
  const notes = [
    str(doc.adminNotes) && `Notes from the older system: ${doc.adminNotes}`,
    str(doc.assignedTo) && `Assigned to ${doc.assignedTo}`,
    doc.status === "Approved" &&
      'Was "Approved" in the older system. Incubate it to give the founder a startup dashboard.',
  ].filter(Boolean);
  for (const note of notes)
    events.push({ at: new Date(), action: "note", status: null, by: "Migration", message: "", internalNote: note });

  const publicProfile = doc.publicProfile ?? {};
  return {
    set: {
      reference: str(doc.applicationId) || `APP-LEGACY-${String(doc._id).slice(-6)}`,
      userId: doc.user ?? null,
      applicant: {
        name: str(personal.name) || str(publicProfile.founder),
        email: str(personal.email),
        phone: str(personal.phone),
        accountType: doc.applicantType === "external" ? "visitor" : (doc.applicantType ?? null),
        institution: doc.applicantType === "student" || doc.applicantType === "faculty" ? "CMRIT" : "",
      },
      track,
      formVersion: 0,
      answers,
      ventureName,
      pitch: pitch.slice(0, 300),
      status,
      statusChangedAt: doc.updatedAt ?? created,
      events,
      startupId: null,
      legacy: true,
    },
    unset: {
      applicationId: "",
      user: "",
      applicantType: "",
      ventureStage: "",
      adminNotes: "",
      assignedTo: "",
      reviewHistory: "",
      published: "",
      publishedCategory: "",
      publicProfile: "",
      formData: "",
    },
    // Incubated or published in the older system: becomes a startup (if there is an account to own it).
    publish:
      doc.status === "Incubated" || doc.published === true
        ? {
            published: doc.published === true,
            profile: {
              name: str(publicProfile.startupName) || ventureName || "Untitled startup",
              tagline: str(publicProfile.sector).slice(0, 120),
              logo: str(publicProfile.logo),
              about: (str(publicProfile.shortDescription) || pitch).slice(0, 2000),
              problem: str(publicProfile.problem).slice(0, 1500),
              solution: str(publicProfile.solution).slice(0, 1500),
              stage: ["Idea", "Prototype", "MVP", "Live", "Scaling"].includes(str(publicProfile.currentStage))
                ? publicProfile.currentStage
                : "Idea",
              sector: "",
              foundedOn: "",
              website: str(publicProfile.website),
              links: (Array.isArray(publicProfile.socialLinks) ? publicProfile.socialLinks : [])
                .map((url: unknown) => {
                  try {
                    const parsed = typeof url === "string" && /^https?:\/\/\S+$/.test(url) ? new URL(url) : null;
                    return parsed ? { label: parsed.hostname.replace(/^www\./, ""), url: url as string } : null;
                  } catch {
                    return null;
                  }
                })
                .filter(Boolean)
                .slice(0, 6),
              extraSections: str(publicProfile.incubationInfo)
                ? [{ heading: "At the incubation centre", body: publicProfile.incubationInfo }]
                : [],
              media: [],
            },
          }
        : null,
  };
}

const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48)
    .replace(/^-|-$/g, "") || "startup";

export async function migrateStartups(db: Db, { apply, log }: { apply: boolean; log: Log }) {
  const applications = db.collection("startupapplications");
  const counts = { applications: 0, startups: 0, publishedWithoutAccount: 0 };
  // The older model's unique index on applicationId would reject converted documents (the field is removed).
  if (apply) {
    const indexes = await applications.indexes().catch(() => []);
    if (indexes.some((index) => index.name === "applicationId_1")) await applications.dropIndex("applicationId_1");
  }
  // People with an application in progress (at most one each, enforced by an index once converted).
  const ACTIVE = ["submitted", "in_review", "meeting_scheduled", "on_hold"];
  const activeUsers = new Set(
    (
      await applications.find({ track: { $exists: true }, status: { $in: ACTIVE }, userId: { $ne: null } }).toArray()
    ).map((d) => String(d.userId)),
  );
  // Newest first, so a person's latest application is the one kept in progress.
  for await (const doc of applications.find({ track: { $exists: false } }).sort({ createdAt: -1 })) {
    const plan = planApplicationUpgrade(doc);
    if (!plan) continue;
    counts.applications += 1;
    let startupId: ObjectId | null = null;
    if (plan.publish) {
      if (!plan.set.userId) {
        counts.publishedWithoutAccount += 1;
        log(
          `! ${plan.set.reference} (${plan.set.ventureName}) was incubated/published but has no account: it stays an application.`,
        );
        // Without an account there is nobody to own a dashboard: back to review, with a note for the admin.
        if (plan.set.status === "incubated") plan.set.status = "in_review";
        plan.set.events.push({
          at: new Date(),
          action: "note",
          status: null,
          by: "Migration",
          message: "",
          internalNote:
            "Incubated or published in the older system, but sent without an account. Ask the founder to register and apply again to get a startup dashboard.",
        });
      } else {
        counts.startups += 1;
        // A run that stopped halfway may already have created this startup.
        const existing = await db.collection("startups").findOne({ applicationId: doc._id });
        startupId = existing ? (existing._id as ObjectId) : new ObjectId();
        if (apply && !existing) {
          let slug = slugify(plan.publish.profile.name);
          if (await db.collection("startups").findOne({ slug })) slug = `${slug}-${randomBytes(2).toString("hex")}`;
          const at = new Date();
          await db.collection("startups").insertOne({
            _id: startupId,
            slug,
            status: "incubating",
            statusReason: "",
            statusChangedAt: at,
            applicationId: doc._id,
            founderId: plan.set.userId,
            profile: plan.publish.profile,
            // Published before: live, but a pitch video is still missing, so the team is asked to complete it.
            feed: plan.publish.published
              ? {
                  status: "live",
                  founderHidden: false,
                  adminHidden: false,
                  adminHiddenReason: "",
                  rejectionReason: "",
                  submittedAt: at,
                  approvedAt: at,
                  updatedAt: at,
                }
              : {
                  status: "draft",
                  founderHidden: false,
                  adminHidden: false,
                  adminHiddenReason: "",
                  rejectionReason: "",
                  submittedAt: null,
                  approvedAt: null,
                  updatedAt: null,
                },
            discontinueRequest: null,
            adminNotes: "",
            lastWeeklyPeriod: null,
            lastMonthlyPeriod: null,
            messagesReadUpTo: { startup: null, admin: null },
            lastMessageId: null,
            lastMessageSide: null,
            incubatedAt: doc.updatedAt ?? at,
            searchText: [plan.publish.profile.name, plan.publish.profile.tagline, plan.set.applicant.name]
              .join(" ")
              .toLowerCase(),
            createdAt: at,
            updatedAt: at,
          });
          await db
            .collection("startupmembers")
            .updateOne(
              { startupId, userId: plan.set.userId },
              { $setOnInsert: { role: "founder", title: "", joinedAt: at, createdAt: at, updatedAt: at } },
              { upsert: true },
            );
        }
        plan.set.status = "incubated";
        plan.set.startupId = startupId;
      }
    }
    if (plan.set.userId && ACTIVE.includes(plan.set.status)) {
      if (activeUsers.has(String(plan.set.userId))) {
        plan.set.status = "withdrawn";
        plan.set.events.push({
          at: new Date(),
          action: "note",
          status: null,
          by: "Migration",
          message: "",
          internalNote:
            "Closed by the migration: the applicant had more than one application in progress (the newest is kept).",
        });
      } else {
        activeUsers.add(String(plan.set.userId));
      }
    }
    log(`${plan.set.reference}: ${doc.status} → ${plan.set.status}${startupId ? " (startup created)" : ""}`);
    if (apply) await applications.updateOne({ _id: doc._id }, { $set: plan.set, $unset: plan.unset });
  }
  return counts;
}
