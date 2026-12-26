import {
  ADMIN_MSME_PAGE_SIZE,
  INVITE_LINK_DAYS,
  MSME_APPLICATION_STATUS_LABELS,
  SUPPORT_REQUEST_STATUS_LABELS,
  type AdminMsmeApplicationsQuery,
  type AdminSupportRequestInput,
  type BusinessMessageView,
  type BusinessView,
  type CreateSupportRequestInput,
  type MsmeApplicationAction,
  type MsmeApplicationInput,
  type MsmeApplicationStatus,
  type MsmeApplicationView,
  type MsmeInviteView,
  type MsmeJoinInput,
  type MsmeSupportOption,
  type SupportRequestStatus,
  type SupportRequestView,
  type UpdateBusinessInput,
} from "@makershub/shared";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { Types, type QueryFilter } from "mongoose";
import { config } from "../../config/env.js";
import { now } from "../../lib/clock.js";
import { sha256Hex } from "../../lib/crypto.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { sendNoticeEmail } from "../../lib/mailer.js";
import { containsInsensitive } from "../../lib/regex.js";
import { nextSequence, padNumber } from "../../lib/sequence.js";
import { BCRYPT_ROUNDS } from "../auth/auth.service.js";
import { createSession, type SessionMeta } from "../auth/session.service.js";
import * as notifications from "../notifications/notification.service.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import {
  BusinessMessageModel,
  BusinessModel,
  MsmeApplicationModel,
  SupportRequestModel,
  type Business,
  type BusinessDocument,
  type MsmeApplication,
  type MsmeApplicationDocument,
  type SupportRequest,
  type SupportRequestDocument,
} from "./msme.model.js";

const DAY = 24 * 60 * 60 * 1000;
const OPEN_STATUSES: MsmeApplicationStatus[] = ["new", "in_discussion"];
const OPEN_REQUESTS: SupportRequestStatus[] = ["requested", "approved", "in_progress"];
const adminApplicationLink = (a: { _id: unknown }) => `/admin/msme/requests/${a._id}`;
const adminBusinessLink = (b: { _id: unknown }, tab = "") =>
  `/admin/msme/businesses/${b._id}${tab ? `?tab=${tab}` : ""}`;
const businessLink = (b: { _id: unknown }, section = "") => `/business/${b._id}${section ? `/${section}` : ""}`;

const BUSINESS_KEYS = [
  "businessName",
  "udyamNumber",
  "organisationType",
  "enterpriseCategory",
  "majorActivity",
  "industry",
  "yearEstablished",
  "employees",
  "turnover",
  "gstin",
  "website",
  "city",
  "state",
  "address",
  "productsServices",
  "description",
  "contactName",
  "designation",
  "email",
  "phone",
] as const;

type BusinessFieldValues = Pick<MsmeApplicationView, (typeof BUSINESS_KEYS)[number]>;

// The business details of an application or a business, as stored (and as returned in views).
const businessFieldsOf = (doc: object): BusinessFieldValues => {
  const source = doc as Record<string, unknown>;
  return Object.fromEntries(
    BUSINESS_KEYS.map((key) => [key, source[key] ?? (key === "yearEstablished" ? null : "")]),
  ) as unknown as BusinessFieldValues;
};

const finishedLabel = (status: MsmeApplicationStatus) =>
  `This request is already ${MSME_APPLICATION_STATUS_LABELS[status].toLowerCase()}`;

// --- Views ----------------------------------------------------------------------------------------------------

const toApplicationView = (a: MsmeApplicationDocument): MsmeApplicationView => ({
  ...businessFieldsOf(a.toObject()),
  id: String(a._id),
  reference: a.reference,
  supportOptions: (a.supportOptions ?? []) as MsmeSupportOption[],
  supportDetails: a.supportDetails ?? "",
  howHeard: a.howHeard ?? "",
  status: a.status,
  businessId: a.businessId ? String(a.businessId) : null,
  inviteSentAt: a.inviteSentAt?.toISOString() ?? null,
  inviteExpiresAt: a.inviteExpiresAt?.toISOString() ?? null,
  inviteEmailSent: a.inviteEmailSent ?? null,
  inviteAccepted: Boolean(a.inviteAcceptedAt),
  events: a.events.map((e) => ({
    at: e.at.toISOString(),
    action: e.action,
    by: e.by,
    message: e.message ?? "",
    note: e.note ?? "",
  })),
  createdAt: a.createdAt.toISOString(),
});

async function unreadFor(business: BusinessDocument, side: "business" | "admin") {
  const readUpTo = business.messagesReadUpTo?.[side] ?? null;
  return BusinessMessageModel.countDocuments({
    businessId: business._id,
    side: side === "business" ? "admin" : "business",
    ...(readUpTo ? { _id: { $gt: readUpTo } } : {}),
  });
}

async function toBusinessView(b: BusinessDocument, viewer: "business" | "admin"): Promise<BusinessView> {
  const [owner, openRequests, unreadMessages] = await Promise.all([
    b.ownerId ? UserModel.findById(b.ownerId).select("name") : null,
    SupportRequestModel.countDocuments({ businessId: b._id, status: { $in: OPEN_REQUESTS } }),
    unreadFor(b, viewer),
  ]);
  return {
    ...businessFieldsOf(b.toObject()),
    id: String(b._id),
    reference: b.reference,
    status: b.status,
    ownerName: owner?.name ?? null,
    ownerJoined: Boolean(b.ownerId),
    openRequests,
    unreadMessages,
    onboardedAt: b.onboardedAt.toISOString(),
    createdAt: b.createdAt.toISOString(),
    ...(viewer === "admin"
      ? { adminNotes: b.adminNotes ?? "", applicationId: b.applicationId ? String(b.applicationId) : null }
      : {}),
  };
}

const toSupportView = (r: SupportRequestDocument, businessName: string): SupportRequestView => ({
  id: String(r._id),
  businessId: String(r.businessId),
  businessName,
  category: r.category as MsmeSupportOption,
  title: r.title,
  description: r.description,
  neededBy: r.neededBy ?? "",
  priority: r.priority,
  status: r.status,
  assignedTo: r.assignedTo ?? "",
  provided: r.provided ?? "",
  history: r.history.map((h) => ({
    at: h.at.toISOString(),
    status: (h.status ?? null) as SupportRequestStatus | null,
    by: h.by,
    message: h.message ?? "",
  })),
  comments: r.comments.map((c) => ({
    id: String(c._id),
    author: { name: c.authorName, role: c.role },
    body: c.body,
    createdAt: c.createdAt.toISOString(),
  })),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

// --- Connecting (public) -------------------------------------------------------------------------------------------

export async function submitApplication(input: MsmeApplicationInput) {
  const { consent: _consent, company: _company, ...fields } = input;
  if (await BusinessModel.exists({ udyamNumber: fields.udyamNumber, status: { $ne: "closed" } })) {
    throw conflict(
      "This business is already an MSME partner of the incubation centre. Log in to open your business dashboard.",
    );
  }
  if (await MsmeApplicationModel.exists({ udyamNumber: fields.udyamNumber, status: { $in: OPEN_STATUSES } })) {
    throw conflict(
      "We have already received a request for this business. The incubation centre will contact you soon.",
    );
  }
  if (await MsmeApplicationModel.exists({ email: fields.email, createdAt: { $gt: new Date(now().getTime() - DAY) } })) {
    throw conflict("You have already sent a request today. The incubation centre will contact you soon.");
  }
  const at = now();
  const year = at.getFullYear();
  const application = await MsmeApplicationModel.create({
    ...fields,
    reference: `MSME-${year}-${padNumber(await nextSequence(`msme-${year}`), 4)}`,
    events: [{ at, action: "submitted", by: fields.contactName, message: "", note: "" }],
  });
  await notifications.notifyAdmins({
    type: "msme_application",
    title: `New MSME request: ${application.businessName}`,
    body: `${application.contactName} · ${application.city} · ${application.supportOptions.join(", ")}`,
    link: adminApplicationLink(application),
  });
  await sendNoticeEmail({
    to: application.email,
    recipientName: application.contactName,
    subject: `We received your request (${application.reference})`,
    paragraphs: [
      `Thank you for reaching out to the CMRIT Incubation Centre on behalf of ${application.businessName}.`,
      "Our team will review your details and get in touch with you shortly to understand how we can help.",
    ],
    details: [
      ["Reference", application.reference],
      ["Support requested", application.supportOptions.join(", ")],
    ],
  });
  return { reference: application.reference };
}

// --- Admin: requests to connect ----------------------------------------------------------------------------------

export async function listApplications(query: AdminMsmeApplicationsQuery) {
  const conditions: QueryFilter<MsmeApplication>[] = [];
  if (query.status === "open") conditions.push({ status: { $in: OPEN_STATUSES } });
  else if (query.status) conditions.push({ status: query.status });
  if (query.q) {
    const regex = containsInsensitive(query.q);
    conditions.push({
      $or: [
        { businessName: regex },
        { contactName: regex },
        { email: regex },
        { udyamNumber: regex },
        { reference: regex },
      ],
    });
  }
  const filter = conditions.length ? { $and: conditions } : {};
  const [applications, total, counts] = await Promise.all([
    MsmeApplicationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * ADMIN_MSME_PAGE_SIZE)
      .limit(ADMIN_MSME_PAGE_SIZE),
    MsmeApplicationModel.countDocuments(filter),
    MsmeApplicationModel.aggregate<{ _id: MsmeApplicationStatus; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  return {
    applications: applications.map(toApplicationView),
    total,
    page: query.page,
    pageSize: ADMIN_MSME_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])) as Partial<
      Record<MsmeApplicationStatus, number>
    >,
  };
}

async function findApplication(id: string) {
  const application = Types.ObjectId.isValid(id) ? await MsmeApplicationModel.findById(id) : null;
  if (!application) throw notFound("Request not found");
  return application;
}

export const getApplication = async (id: string) => toApplicationView(await findApplication(id));

// A new invitation link (replacing any earlier one) by email. Returns the link and whether the email went out:
// the admin sees the link once, to share it another way if email is not working.
async function sendInvitation(application: MsmeApplicationDocument, message: string) {
  const token = randomBytes(32).toString("hex");
  application.inviteTokenHash = sha256Hex(token);
  application.inviteSentAt = now();
  application.inviteExpiresAt = new Date(now().getTime() + INVITE_LINK_DAYS * DAY);
  const existing = await UserModel.exists({ email: application.email });
  const url = `${config.appUrl}/business/join?token=${token}`;
  const sent = await sendNoticeEmail({
    to: application.email,
    recipientName: application.contactName,
    subject: `Welcome aboard! ${application.businessName} is now a CMRIT MSME partner`,
    paragraphs: [
      `Great news! The CMRIT Incubation Centre is delighted to officially welcome ${application.businessName} as an MSME partner.`,
      ...(message ? [message] : []),
      "As a partner you can use our labs and equipment, work with our faculty experts and student teams, get guidance on government schemes, and track everything from your own business dashboard.",
      existing
        ? "Click the button below and log in with this email address to open your business dashboard."
        : "Click the button below to set your password and open your business dashboard. After that, just use Login on our website.",
      `The link is valid for ${INVITE_LINK_DAYS} days. We look forward to building great things together!`,
    ],
    details: [["Reference", application.reference]],
    action: { label: existing ? "Open your business dashboard" : "Set up your account", url },
  });
  application.inviteEmailSent = sent;
  return { sent, url };
}

// For a business that already has an account (from the older form): no link to set up, just log in.
function sendWelcomeBackEmail(application: MsmeApplicationDocument, message: string) {
  return sendNoticeEmail({
    to: application.email,
    recipientName: application.contactName,
    subject: `Welcome aboard! ${application.businessName} is now a CMRIT MSME partner`,
    paragraphs: [
      `Great news! The CMRIT Incubation Centre is delighted to officially welcome ${application.businessName} as an MSME partner.`,
      ...(message ? [message] : []),
      "As a partner you can use our labs and equipment, work with our faculty experts and student teams, get guidance on government schemes, and track everything from your own business dashboard.",
      "Log in with your existing account to open your business dashboard. We look forward to building great things together!",
    ],
    details: [["Reference", application.reference]],
    action: { label: "Open your business dashboard", url: `${config.appUrl}/business` },
  });
}

export async function actOnApplication(admin: UserDocument, id: string, action: MsmeApplicationAction) {
  const application = await findApplication(id);
  const at = now();
  const finished = application.status === "onboarded" || application.status === "declined";
  // Returned once after (re)sending an invitation; only its hash is stored.
  let inviteLink: string | null = null;

  switch (action.action) {
    case "note":
      application.events.push({ at, action: "note", by: admin.name, message: "", note: action.note });
      break;
    case "discuss":
      if (finished) throw conflict(finishedLabel(application.status));
      application.status = "in_discussion";
      application.events.push({ at, action: "in_discussion", by: admin.name, message: "", note: action.note });
      break;
    case "decline":
      if (finished) throw conflict(finishedLabel(application.status));
      application.status = "declined";
      application.events.push({ at, action: "declined", by: admin.name, message: action.message, note: action.note });
      if (action.message) {
        await sendNoticeEmail({
          to: application.email,
          recipientName: application.contactName,
          subject: `About your request (${application.reference})`,
          paragraphs: [
            `Thank you for your interest in partnering with the CMRIT Incubation Centre on behalf of ${application.businessName}.`,
            action.message,
          ],
        });
      }
      break;
    case "onboard": {
      if (finished) throw conflict(finishedLabel(application.status));
      // Older records were not unique per Udyam number, so check again before creating a second business.
      const partner = await BusinessModel.findOne({ udyamNumber: application.udyamNumber, status: { $ne: "closed" } });
      if (partner) {
        throw conflict(`This business is already a partner (${partner.reference}). Decline this request instead.`);
      }
      // Claim the request first, so two clicks can't create two businesses. The version bump makes any other
      // change saved from an earlier copy of the request (a decline at the same moment) fail instead of winning.
      const previous = application.status;
      const claimed = await MsmeApplicationModel.updateOne(
        { _id: application._id, status: { $in: OPEN_STATUSES } },
        { $set: { status: "onboarded" }, $inc: { __v: 1 } },
      );
      if (claimed.modifiedCount === 0) throw conflict("This request has just been handled");
      // A business that registered with an account under the older form keeps it, and needs no invitation.
      const ownerId = application.userId ?? null;
      let business;
      try {
        business = await BusinessModel.create({
          ...businessFieldsOf(application.toObject()),
          reference: application.reference,
          applicationId: application._id,
          ownerId,
          onboardedAt: at,
        });
      } catch (error) {
        // Put the request back, so the admin can try again instead of it being stuck as onboarded.
        await MsmeApplicationModel.updateOne(
          { _id: application._id, status: "onboarded", businessId: null },
          { $set: { status: previous }, $inc: { __v: 1 } },
        );
        throw error;
      }
      const fresh = await findApplication(id);
      fresh.businessId = business._id;
      let note: string;
      if (ownerId) {
        fresh.inviteAcceptedAt = at;
        const sent = await sendWelcomeBackEmail(fresh, action.message);
        note = sent
          ? "They already have an account, so a welcome email was sent asking them to log in."
          : "They already have an account and can log in to their dashboard (email is not set up).";
      } else {
        const invite = await sendInvitation(fresh, action.message);
        inviteLink = invite.url;
        note = invite.sent
          ? "Invitation email sent."
          : "The invitation email could not be sent; the link was shown to the admin to share.";
      }
      fresh.events.push({ at, action: "onboarded", by: admin.name, message: action.message, note });
      await fresh.save();
      return { application: toApplicationView(fresh), inviteLink };
    }
    case "resend_invite": {
      if (application.status !== "onboarded") throw conflict("Only onboarded businesses get an invitation");
      if (application.inviteAcceptedAt) throw conflict("The invitation has already been accepted");
      const invite = await sendInvitation(application, "");
      inviteLink = invite.url;
      application.events.push({
        at,
        action: "invite_resent",
        by: admin.name,
        message: "",
        note: invite.sent ? "" : "The invitation email could not be sent; the link was shown to the admin to share.",
      });
      break;
    }
  }
  await application.save();
  return { application: toApplicationView(application), inviteLink };
}

// --- Joining from the invitation -------------------------------------------------------------------------------

async function findInvitation(token: string) {
  const application = await MsmeApplicationModel.findOne({ inviteTokenHash: sha256Hex(token), status: "onboarded" });
  if (!application || !application.businessId) throw notFound("This invitation link is not valid");
  if (application.inviteAcceptedAt) {
    throw conflict("This invitation has already been used. Log in to open your business dashboard.");
  }
  if (!application.inviteExpiresAt || application.inviteExpiresAt <= now()) {
    throw conflict("This invitation link has expired. Ask the incubation centre to send a new one.");
  }
  return application;
}

export async function getInvitation(token: string): Promise<MsmeInviteView> {
  const application = await findInvitation(token);
  return {
    businessName: application.businessName,
    email: application.email,
    contactName: application.contactName,
    accountExists: Boolean(await UserModel.exists({ email: application.email })),
  };
}

async function attachOwner(application: MsmeApplicationDocument, user: UserDocument) {
  // The business gets one account: never replace an owner who is already set.
  const taken = await BusinessModel.exists({ _id: application.businessId, ownerId: { $nin: [null, user._id] } });
  if (taken) throw conflict("This business already has an account. Log in with it to open the dashboard.");
  // Use the link once only, even if it is opened twice at the same moment.
  const used = await MsmeApplicationModel.findOneAndUpdate(
    { _id: application._id, inviteAcceptedAt: null },
    {
      // The hash is kept, so opening the link again explains that it was used (inviteAcceptedAt makes it single-use).
      $set: { inviteAcceptedAt: now() },
      $push: { events: { at: now(), action: "joined", by: user.name, message: "", note: "" } },
    },
    { returnDocument: "after" },
  );
  if (!used) throw conflict("This invitation has already been used. Log in to open your business dashboard.");
  // Never replace an owner who is already set (the business gets one account).
  const business = await BusinessModel.findOneAndUpdate(
    { _id: application.businessId, $or: [{ ownerId: null }, { ownerId: user._id }] },
    { $set: { ownerId: user._id } },
    { returnDocument: "after" },
  );
  if (!business) throw conflict("This business already has an account. Log in with it to open the dashboard.");
  if (!user.roles.includes("msme")) {
    user.roles.push("msme");
    await user.save();
  }
  await notifications.notifyAdmins({
    type: "msme_onboarded",
    title: `${business.businessName} set up its business dashboard`,
    body: user.name,
    link: adminBusinessLink(business),
  });
  return business;
}

// New account: the emailed link proves the email address, so the account starts verified.
export async function joinWithNewAccount(input: MsmeJoinInput, meta: SessionMeta) {
  const application = await findInvitation(input.token);
  if (await UserModel.exists({ email: application.email })) {
    throw conflict("An account with this email already exists. Log in with it to accept the invitation.");
  }
  const user = new UserModel({
    name: input.name,
    email: application.email,
    password: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    accountType: "visitor",
    phone: application.phone,
    institution: application.businessName,
    place: application.city,
    visitPurpose: "MSME partner",
    roles: ["msme"],
    emailVerified: true,
    emailVerifiedAt: now(),
    profileCompletedAt: now(),
  });
  await user.save();
  const business = await attachOwner(application, user);
  const { token } = await createSession(user._id, meta);
  return { user, token, businessId: String(business._id) };
}

// Existing account (logged in with the invited email).
export async function claimInvitation(user: UserDocument, token: string) {
  if (isAdmin(user)) throw forbidden("Log in with the business's own account");
  const application = await findInvitation(token);
  if (user.email.toLowerCase() !== application.email) {
    throw forbidden(`This invitation was sent to ${application.email}. Log in with that email to accept it.`);
  }
  const business = await attachOwner(application, user);
  return { businessId: String(business._id) };
}

// --- Business dashboard -----------------------------------------------------------------------------------------

export type BusinessAccess = { business: BusinessDocument; side: "business" | "admin"; user: UserDocument };

// The owner or the admin; anyone else gets 404.
export async function accessBusiness(user: UserDocument, id: string): Promise<BusinessAccess> {
  const business = Types.ObjectId.isValid(id) ? await BusinessModel.findById(id) : null;
  if (!business) throw notFound("Business not found");
  if (isAdmin(user)) return { business, side: "admin", user };
  if (!business.ownerId?.equals(user._id)) throw notFound("Business not found");
  return { business, side: "business", user };
}

export async function listMyBusinesses(user: UserDocument) {
  const businesses = await BusinessModel.find({ ownerId: user._id }).sort({ onboardedAt: -1 });
  return Promise.all(businesses.map((b) => toBusinessView(b, "business")));
}

export const getBusiness = (access: BusinessAccess) => toBusinessView(access.business, access.side);

export async function updateBusiness(access: BusinessAccess, input: UpdateBusinessInput) {
  const { business, side } = access;
  if (side === "business" && business.status === "closed") throw forbidden("This partnership has been closed");
  const { status, adminNotes, ...fields } = input;
  business.set(fields);
  if (side === "admin") {
    if (status) business.status = status;
    if (adminNotes !== undefined) business.adminNotes = adminNotes;
  }
  await business.save();
  return toBusinessView(business, side);
}

export async function listBusinessesForAdmin(query: { status?: string; q?: string }) {
  const conditions: QueryFilter<Business>[] = [];
  if (query.status === "active" || query.status === "paused" || query.status === "closed") {
    conditions.push({ status: query.status });
  }
  if (query.q) conditions.push({ searchText: containsInsensitive(query.q) });
  const businesses = await BusinessModel.find(conditions.length ? { $and: conditions } : {})
    .sort({ onboardedAt: -1 })
    .limit(200);
  return Promise.all(businesses.map((b) => toBusinessView(b, "admin")));
}

// --- Support requests ("resources needed") ----------------------------------------------------------------------

export async function listSupportRequests({ business }: BusinessAccess) {
  const requests = await SupportRequestModel.find({ businessId: business._id }).sort({ createdAt: -1 });
  return requests.map((r) => toSupportView(r, business.businessName));
}

export async function createSupportRequest(access: BusinessAccess, input: CreateSupportRequestInput) {
  const { business, user, side } = access;
  if (business.status !== "active") throw forbidden("Requests can be made while the partnership is active");
  const request = await SupportRequestModel.create({
    businessId: business._id,
    ...input,
    history: [{ at: now(), status: "requested", by: side === "admin" ? "Incubation centre" : user.name, message: "" }],
  });
  if (side === "business") {
    await notifications.notifyAdmins({
      type: "support_request",
      title: `${business.businessName} needs: ${request.title}`,
      body: `${request.category} · ${request.priority} priority`,
      link: adminBusinessLink(business, "requests"),
    });
  }
  return toSupportView(request, business.businessName);
}

async function findRequest(business: BusinessDocument, id: string) {
  const request = Types.ObjectId.isValid(id)
    ? await SupportRequestModel.findOne({ _id: id, businessId: business._id })
    : null;
  if (!request) throw notFound("Request not found");
  return request;
}

export async function updateSupportRequestAsAdmin(access: BusinessAccess, id: string, input: AdminSupportRequestInput) {
  const { business } = access;
  const request = await findRequest(business, id);
  const changed = Boolean(input.status && input.status !== request.status);
  if (input.status) request.status = input.status;
  if (input.assignedTo !== undefined) request.assignedTo = input.assignedTo;
  if (input.provided !== undefined) request.provided = input.provided;
  if (changed || input.message) {
    request.history.push({
      at: now(),
      status: changed ? request.status : null,
      by: "Incubation centre",
      message: input.message ?? "",
    });
  }
  await request.save();
  if (business.ownerId && (changed || input.message)) {
    await notifications.notifyUser(business.ownerId, {
      type: "support_request",
      title: changed
        ? `${request.title}: ${SUPPORT_REQUEST_STATUS_LABELS[request.status].toLowerCase()}`
        : `New update on "${request.title}"`,
      body: (input.message ?? "").slice(0, 160),
      link: businessLink(business, "requests"),
    });
  }
  return toSupportView(request, business.businessName);
}

// A closed partnership's dashboard is read-only for the business (the admin can still write).
const assertBusinessCanWrite = ({ business, side }: BusinessAccess) => {
  if (side === "business" && business.status === "closed") throw forbidden("This partnership has been closed");
};

export async function commentOnSupportRequest(access: BusinessAccess, id: string, body: string) {
  assertBusinessCanWrite(access);
  const { business, side, user } = access;
  const request = await findRequest(business, id);
  request.comments.push({ authorName: side === "admin" ? "Incubation centre" : user.name, role: side, body });
  await request.save();
  const notice = {
    type: "support_request" as const,
    title: `New message on "${request.title}"`,
    body: body.slice(0, 160),
  };
  if (side === "admin") {
    if (business.ownerId) {
      await notifications.notifyUser(business.ownerId, { ...notice, link: businessLink(business, "requests") });
    }
  } else {
    await notifications.notifyAdmins({
      ...notice,
      title: `${business.businessName}: ${notice.title}`,
      link: adminBusinessLink(business, "requests"),
    });
  }
  return toSupportView(request, business.businessName);
}

// All requests across businesses, for the admin's queue.
export async function listAllSupportRequests(status?: string) {
  const filter: QueryFilter<SupportRequest> =
    status === "open"
      ? { status: { $in: OPEN_REQUESTS } }
      : status && status in SUPPORT_REQUEST_STATUS_LABELS
        ? { status: status as SupportRequestStatus }
        : {};
  const requests = await SupportRequestModel.find(filter).sort({ createdAt: -1 }).limit(300);
  const businesses = await BusinessModel.find({ _id: { $in: requests.map((r) => r.businessId) } }).select(
    "businessName",
  );
  const names = new Map(businesses.map((b) => [String(b._id), b.businessName]));
  return requests.map((r) => toSupportView(r, names.get(String(r.businessId)) ?? "Business"));
}

// --- Messages ---------------------------------------------------------------------------------------------------

const toMessageView = (m: InstanceType<typeof BusinessMessageModel>): BusinessMessageView => ({
  id: String(m._id),
  side: m.side,
  authorName: m.authorName,
  body: m.body,
  createdAt: m.createdAt.toISOString(),
});

export async function listMessages(access: BusinessAccess) {
  const { business, side } = access;
  const messages = (
    await BusinessMessageModel.find({ businessId: business._id }).sort({ _id: -1 }).limit(100)
  ).reverse();
  const newest = messages.at(-1);
  if (newest) {
    business.set(`messagesReadUpTo.${side}`, newest._id);
    await business.save();
  }
  return messages.map(toMessageView);
}

export async function sendMessage(access: BusinessAccess, body: string) {
  assertBusinessCanWrite(access);
  const { business, side, user } = access;
  const message = await BusinessMessageModel.create({
    businessId: business._id,
    side,
    authorName: side === "admin" ? "Incubation centre" : user.name,
    authorId: user._id,
    body,
  });
  business.lastMessageId = message._id;
  business.lastMessageSide = side;
  business.set(`messagesReadUpTo.${side}`, message._id);
  await business.save();
  if (side === "admin") {
    if (business.ownerId) {
      await notifications.notifyUser(business.ownerId, {
        type: "business_message",
        title: "New message from the incubation centre",
        body: body.slice(0, 140),
        link: businessLink(business, "messages"),
      });
    }
  } else {
    await notifications.notifyAdmins({
      type: "business_message",
      title: `${business.businessName}: new message`,
      body: body.slice(0, 140),
      link: adminBusinessLink(business, "messages"),
    });
  }
  return toMessageView(message);
}
