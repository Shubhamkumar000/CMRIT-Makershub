// Phase 3 data migration (run by scripts/migrations/002-operations.ts): turns documents written by the
// previous version into the new shapes. Kept here, not in the script, so it can be tested.
import type { AnyBulkWriteOperation, Db, Document, ObjectId } from "mongodb";

const DAY = 24 * 60 * 60 * 1000;
export const NOTIFICATION_RETENTION_MS = 90 * DAY;

const OLD_CATEGORY_LABELS: Record<string, string> = {
  "3d-printing": "3D printing",
  "laser-cutting": "Laser cutting",
  cnc: "CNC",
  electronics: "Electronics",
  general: "General",
};

const wholeRupees = (value: unknown) => (typeof value === "number" && value >= 0 ? Math.round(value) : 0);

// Old item: { fee, cmritFee, quantity, available, category (fixed list), status: available|maintenance|unavailable }.
// The old flat fee becomes the hourly price; the admin should review prices after the migration.
export function planItemUpgrade(doc: Document): { $set: Document; $unset: Document } | null {
  if (doc.bookable !== undefined) return null;
  const quantity = typeof doc.quantity === "number" && doc.quantity >= 0 ? Math.floor(doc.quantity) : 0;
  return {
    $set: {
      category:
        OLD_CATEGORY_LABELS[doc.category] ??
        (typeof doc.category === "string" && doc.category ? doc.category : "General"),
      location: "",
      parentId: null,
      quantity,
      unitsOutOfService: doc.status === "maintenance" ? quantity : 0,
      bookable: doc.status !== "unavailable",
      pricePerHour: wholeRupees(doc.fee),
      reportable: true,
      image: doc.image ?? "",
      description: doc.description ?? "",
      status: "active",
    },
    $unset: { fee: "", cmritFee: "", available: "" },
  };
}

// Old booking: flat { name, phone, email, serviceName, fee, date (free text), isCmritStudent, usn, branch, status }.
// Kept as a "legacy" booking: no time slots, shown in history only.
export function planBookingUpgrade(doc: Document): Document | null {
  if (doc.price !== undefined) return null;
  const fee = wholeRupees(doc.fee);
  const cancelled = doc.status === "cancelled";
  return {
    _id: doc._id,
    invoiceNumber: doc.invoiceNumber,
    userId: doc.userId ?? null,
    item: {
      id: null,
      name: String(doc.serviceName ?? "Booking").replace(/^Hardware:\s*/, ""),
      category: "",
      location: "",
    },
    date: null,
    legacyDate: typeof doc.date === "string" ? doc.date : null,
    slots: [],
    startsAt: null,
    endsAt: null,
    customer: {
      name: doc.name ?? "",
      email: doc.email ?? "",
      phone: doc.phone ?? "",
      accountType: doc.isCmritStudent ? "student" : null,
      usn: doc.usn ?? null,
      department: doc.branch ?? null,
      institution: null,
    },
    price: {
      pricePerHour: fee,
      hours: 1,
      subtotal: fee,
      offerApplied: false,
      discountPercent: 0,
      discount: 0,
      total: fee,
    },
    status: cancelled ? "cancelled" : "confirmed",
    paymentStatus: doc.paymentStatus ?? "pending",
    paymentReference: "",
    cancellation: cancelled ? { at: doc.updatedAt ?? doc.createdAt ?? new Date(), by: "admin", reason: "" } : null,
    legacy: true,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

// Old ticket: { userName, userEmail, equipment (free text), priority (always "medium") }. Priority was never chosen
// by anyone, so it is cleared.
export function planTicketUpgrade(doc: Document, reference: string): Document | null {
  if (doc.reference !== undefined) return null;
  const createdAt: Date = doc.createdAt ?? new Date();
  return {
    _id: doc._id,
    reference,
    userId: doc.userId,
    reporter: { name: doc.userName ?? "", email: doc.userEmail ?? "" },
    item: doc.equipment ? { id: null, name: String(doc.equipment), category: "", location: "" } : null,
    location: doc.equipment ? "" : "Not specified",
    title: doc.title ?? "",
    description: doc.description ?? "",
    photos: [],
    status: ["open", "in-progress", "resolved", "closed"].includes(doc.status) ? doc.status : "open",
    priority: null,
    assignedTo: doc.assignedTo ?? "",
    resolvedAt: doc.status === "resolved" ? (doc.updatedAt ?? createdAt) : null,
    closedAt: null,
    comments: [],
    history: [
      {
        at: createdAt,
        by: { id: doc.userId ?? null, name: doc.userName ?? "", role: "member" },
        action: "created",
        from: null,
        to: "open",
      },
    ],
    createdAt,
    updatedAt: doc.updatedAt ?? createdAt,
  };
}

const OLD_NOTIFICATION_TYPES: Record<string, string> = {
  ticket_created: "ticket_created",
  ticket_updated: "ticket_status_changed",
  ticket_resolved: "ticket_status_changed",
};

// Old notification: { message, ticketId, read, type }.
export function planNotificationUpgrade(
  doc: Document,
  adminIds: ReadonlySet<string>,
): { $set: Document; $unset: Document } | null {
  if (doc.title !== undefined) return null;
  const ticketId = doc.ticketId as ObjectId | undefined;
  const forAdmin = adminIds.has(String(doc.userId));
  const createdAt: Date = doc.createdAt ?? new Date();
  return {
    $set: {
      title: doc.message ?? "Notification",
      body: "",
      link: ticketId ? (forAdmin ? `/admin/tickets/${ticketId}` : `/tickets/${ticketId}`) : null,
      type: OLD_NOTIFICATION_TYPES[doc.type] ?? "system",
      read: doc.read ?? false,
      expiresAt: new Date(createdAt.getTime() + NOTIFICATION_RETENTION_MS),
    },
    $unset: { message: "", ticketId: "" },
  };
}

type Log = (line: string) => void;

// Runs the whole migration on a database. With apply=false it only reports what it would change.
export async function migrateOperations(db: Db, { apply, log }: { apply: boolean; log: Log }) {
  const write = async (collection: string, operations: AnyBulkWriteOperation<Document>[]) => {
    if (!apply || operations.length === 0) return;
    const result = await db.collection(collection).bulkWrite(operations, { ordered: false });
    log(`  ${collection}: modified ${result.modifiedCount}`);
  };

  // Inventory
  const itemOps: AnyBulkWriteOperation<Document>[] = [];
  const priced: string[] = [];
  for await (const doc of db.collection("inventories").find({})) {
    const plan = planItemUpgrade(doc);
    if (!plan) continue;
    itemOps.push({ updateOne: { filter: { _id: doc._id }, update: plan } });
    priced.push(`${doc.name}: Rs.${plan.$set.pricePerHour}/hour${plan.$set.bookable ? "" : " (not bookable)"}`);
  }
  log(`Inventory items to convert: ${itemOps.length}`);
  for (const line of priced) log(`  ${line}`);
  if (priced.length > 0) log("  Old flat fees become hourly prices: review them in Admin > Inventory.");
  await write("inventories", itemOps);

  // Bookings
  const bookingOps: AnyBulkWriteOperation<Document>[] = [];
  for await (const doc of db.collection("bookings").find({})) {
    const replacement = planBookingUpgrade(doc);
    if (replacement) bookingOps.push({ replaceOne: { filter: { _id: doc._id }, replacement } });
  }
  log(`Bookings to keep as history (legacy, no time slot): ${bookingOps.length}`);
  await write("bookings", bookingOps);

  // Tickets: references continue the ticket counter, oldest ticket first.
  const counters = db.collection<{ _id: string; seq: number }>("counters");
  let seq = (await counters.findOne({ _id: "ticket" }))?.seq ?? 0;
  const ticketOps: AnyBulkWriteOperation<Document>[] = [];
  for await (const doc of db
    .collection("tickets")
    .find({ reference: { $exists: false } })
    .sort({ createdAt: 1 })) {
    seq += 1;
    const replacement = planTicketUpgrade(doc, `TKT-${String(seq).padStart(5, "0")}`);
    if (replacement) ticketOps.push({ replaceOne: { filter: { _id: doc._id }, replacement } });
  }
  log(`Tickets to convert: ${ticketOps.length}`);
  await write("tickets", ticketOps);
  if (apply && ticketOps.length > 0) await counters.updateOne({ _id: "ticket" }, { $max: { seq } }, { upsert: true });

  // Notifications
  const admins = await db.collection("users").find({ accountType: "admin" }).project({ _id: 1 }).toArray();
  const adminIds = new Set(admins.map((user) => String(user._id)));
  const notificationOps: AnyBulkWriteOperation<Document>[] = [];
  for await (const doc of db.collection("notifications").find({ title: { $exists: false } })) {
    const plan = planNotificationUpgrade(doc, adminIds);
    if (plan) notificationOps.push({ updateOne: { filter: { _id: doc._id }, update: plan } });
  }
  log(`Notifications to convert: ${notificationOps.length} (any older than 90 days then expire)`);
  await write("notifications", notificationOps);

  return {
    items: itemOps.length,
    bookings: bookingOps.length,
    tickets: ticketOps.length,
    notifications: notificationOps.length,
  };
}
