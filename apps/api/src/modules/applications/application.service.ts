import {
  ACTIVE_APPLICATION_STATUSES,
  ADMIN_APPLICATIONS_PAGE_SIZE,
  answerFileUrls,
  answersSchema,
  APPLICATION_STATUS_LABELS,
  isFinalApplicationStatus,
  ventureNameOf,
  venturePitchOf,
  type AdminApplicationsQuery,
  type AdminSetApplicationStatusInput,
  type ApplicantView,
  type ApplicationAnswers,
  type ApplicationEvent,
  type ApplicationStatus,
  type ApplicationSummaryRow,
  type ApplicationTrack,
  type ApplicationView,
  type CreateMeetingInput,
  type IncubateApplicationInput,
  type InsightStatus,
  type SubmitApplicationInput,
} from "@makershub/shared";
import { Types, type QueryFilter } from "mongoose";
import { config } from "../../config/env.js";
import { now } from "../../lib/clock.js";
import { conflict, notFound, validationFailed } from "../../lib/errors.js";
import { sendNoticeEmail } from "../../lib/mailer.js";
import { containsInsensitive } from "../../lib/regex.js";
import { nextSequence, padNumber } from "../../lib/sequence.js";
import { isDuplicateKeyError } from "../../db/transaction.js";
import { isOwnStoredFileUrl } from "../../lib/storage.js";
import { getApplicationSummary, requestApplicationSummary } from "../ai/application-summary.js";
import { InsightModel } from "../ai/insight.model.js";
import { createApplicationMeeting, listApplicationMeetings } from "../meetings/meeting.service.js";
import * as notifications from "../notifications/notification.service.js";
import { createStartupFromApplication } from "../startups/startup.service.js";
import { StartupModel } from "../startups/startup.model.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import { ApplicationModel, type Application, type ApplicationDocument } from "./application.model.js";

const memberLink = "/dashboard?tab=incubation";
const adminLink = (application: ApplicationDocument) => `/admin/applications/${application._id}`;

const institutionOf = (user: Pick<UserDocument, "accountType" | "institution">) =>
  user.accountType === "student" || user.accountType === "faculty" ? "CMRIT" : (user.institution ?? "");

function assertOwnFiles(track: ApplicationTrack, answers: ApplicationAnswers) {
  if (answerFileUrls(track, answers).some((url) => !isOwnStoredFileUrl(url))) {
    throw validationFailed([{ path: "answers", msg: "Files must be uploaded through the form" }]);
  }
}

// --- Views ----------------------------------------------------------------------------------------------------

const ADMIN_ACTIONS = new Set(["status", "meeting", "incubated"]);

function toEvents(application: ApplicationDocument, forAdmin: boolean): ApplicationEvent[] {
  return application.events
    .filter((e) => forAdmin || e.action !== "note")
    .map((e) => ({
      at: e.at.toISOString(),
      action: e.action,
      status: (e.status ?? null) as ApplicationStatus | null,
      // Applicants see decisions as coming from the incubation centre, not a named admin.
      by: forAdmin || !ADMIN_ACTIONS.has(e.action) ? e.by : "Incubation centre",
      message: e.message ?? "",
      ...(forAdmin ? { internalNote: e.internalNote ?? "" } : {}),
    }));
}

async function toView(application: ApplicationDocument, viewer: UserDocument): Promise<ApplicationView> {
  const forAdmin = isAdmin(viewer);
  const status = application.status as ApplicationStatus;
  const startup = application.startupId ? await StartupModel.findById(application.startupId).select("slug") : null;
  const view: ApplicationView = {
    id: String(application._id),
    reference: application.reference,
    track: application.track as ApplicationTrack,
    ventureName: application.ventureName,
    answers: (application.answers ?? {}) as ApplicationAnswers,
    status,
    statusLabel: APPLICATION_STATUS_LABELS[status],
    canEdit: !forAdmin && status === "submitted" && !application.legacy,
    canWithdraw: !forAdmin && !isFinalApplicationStatus(status),
    startupId: application.startupId ? String(application.startupId) : null,
    startupSlug: startup?.slug ?? null,
    events: toEvents(application, forAdmin),
    createdAt: application.createdAt.toISOString(),
    updatedAt: application.updatedAt.toISOString(),
  };
  if (forAdmin) {
    const user = application.userId ? await UserModel.findById(application.userId) : null;
    const snapshot = application.applicant;
    view.applicant = {
      id: application.userId ? String(application.userId) : "",
      name: user?.name ?? snapshot.name,
      email: user?.email ?? snapshot.email,
      phone: user?.phone ?? snapshot.phone,
      accountType: user?.accountType ?? snapshot.accountType ?? null,
      institution: user ? institutionOf(user) : snapshot.institution,
    } satisfies ApplicantView;
    view.summary = await getApplicationSummary(application._id);
  }
  return view;
}

// --- Applicant ----------------------------------------------------------------------------------------------------

export async function submitApplication(user: UserDocument, input: SubmitApplicationInput) {
  assertOwnFiles(input.track, input.answers);
  if (await ApplicationModel.exists({ userId: user._id, status: { $in: ACTIVE_APPLICATION_STATUSES } })) {
    throw conflict("You already have an application in progress. You can apply again once it has a decision.");
  }
  const at = now();
  const year = at.getFullYear();
  const application = await createOrConflict({
    reference: `APP-${year}-${padNumber(await nextSequence(`application-${year}`), 4)}`,
    userId: user._id,
    applicant: {
      name: user.name,
      email: user.email,
      phone: user.phone ?? "",
      accountType: user.accountType,
      institution: institutionOf(user),
    },
    track: input.track,
    answers: input.answers,
    ventureName: ventureNameOf(input.track, input.answers),
    pitch: venturePitchOf(input.track, input.answers).slice(0, 300),
    status: "submitted",
    statusChangedAt: at,
    events: [{ at, action: "submitted", status: "submitted", by: user.name, message: "Application received." }],
  });

  await notifications.notifyAdmins({
    type: "application_submitted",
    title: `New ${input.track === "idea" ? "idea" : "startup"} application: ${application.ventureName}`,
    body: `${user.name} · ${application.reference}`,
    link: adminLink(application),
  });
  await requestApplicationSummary(application._id, input.track, input.answers);
  return toView(application, user);
}

// The unique index catches a second application submitted at the same moment as the first.
async function createOrConflict(doc: Record<string, unknown>) {
  try {
    return await ApplicationModel.create(doc);
  } catch (error) {
    if (isDuplicateKeyError(error, "userId")) {
      throw conflict("You already have an application in progress. You can apply again once it has a decision.");
    }
    throw error;
  }
}

export async function listMyApplications(user: UserDocument) {
  const applications = await ApplicationModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20);
  return Promise.all(applications.map((a) => toView(a, user)));
}

async function findVisible(user: UserDocument, id: string) {
  const application = Types.ObjectId.isValid(id) ? await ApplicationModel.findById(id) : null;
  if (!application || (!isAdmin(user) && !application.userId?.equals(user._id))) {
    throw notFound("Application not found");
  }
  return application;
}

export async function getApplication(user: UserDocument, id: string) {
  const application = await findVisible(user, id);
  return {
    application: await toView(application, user),
    meetings: await listApplicationMeetings(application._id, user),
  };
}

export async function updateAnswers(
  user: UserDocument,
  id: string,
  rawAnswers: Record<string, Record<string, unknown>>,
) {
  const application = await findVisible(user, id);
  if (isAdmin(user) || application.status !== "submitted" || application.legacy) {
    throw conflict("Your application can no longer be edited: the review has started.");
  }
  const track = application.track as ApplicationTrack;
  const parsed = answersSchema(track).safeParse(rawAnswers);
  if (!parsed.success) {
    throw validationFailed(
      parsed.error.issues.map((i) => ({ path: ["answers", ...i.path].join("."), msg: i.message })),
    );
  }
  assertOwnFiles(track, parsed.data);
  application.answers = parsed.data;
  application.markModified("answers");
  application.ventureName = ventureNameOf(track, parsed.data);
  application.pitch = venturePitchOf(track, parsed.data).slice(0, 300);
  application.events.push({ at: now(), action: "edited", status: null, by: user.name, message: "Application edited." });
  await application.save();
  await requestApplicationSummary(application._id, track, parsed.data);
  return toView(application, user);
}

export async function withdrawApplication(user: UserDocument, id: string, reason: string) {
  const application = await findVisible(user, id);
  if (isAdmin(user) || isFinalApplicationStatus(application.status as ApplicationStatus)) {
    throw conflict("This application already has a decision");
  }
  application.status = "withdrawn";
  application.statusChangedAt = now();
  application.events.push({
    at: now(),
    action: "withdrawn",
    status: "withdrawn",
    by: user.name,
    message: reason ? `Withdrawn: ${reason}` : "Withdrawn by the applicant.",
  });
  await application.save();
  await notifications.notifyAdmins({
    type: "application_status",
    title: `${application.ventureName} was withdrawn by the applicant`,
    body: reason.slice(0, 140),
    link: adminLink(application),
  });
  return toView(application, user);
}

// --- Admin --------------------------------------------------------------------------------------------------------

export async function listApplicationsForAdmin(query: AdminApplicationsQuery) {
  const conditions: QueryFilter<Application>[] = [];
  if (query.status === "active") conditions.push({ status: { $in: ACTIVE_APPLICATION_STATUSES } });
  else if (query.status) conditions.push({ status: query.status });
  if (query.track) conditions.push({ track: query.track });
  if (query.q) {
    const pattern = containsInsensitive(query.q);
    conditions.push({
      $or: [
        { reference: pattern },
        { ventureName: pattern },
        { "applicant.name": pattern },
        { "applicant.email": pattern },
      ],
    });
  }
  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const [applications, total, counts] = await Promise.all([
    ApplicationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * ADMIN_APPLICATIONS_PAGE_SIZE)
      .limit(ADMIN_APPLICATIONS_PAGE_SIZE),
    ApplicationModel.countDocuments(filter),
    ApplicationModel.aggregate<{ _id: ApplicationStatus; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  const insights = await InsightModel.find({
    kind: "application_summary",
    subjectId: { $in: applications.map((a) => a._id) },
  }).select("subjectId status");
  const aiById = new Map(insights.map((i) => [String(i.subjectId), i.status as InsightStatus]));
  const rows: ApplicationSummaryRow[] = applications.map((a) => ({
    id: String(a._id),
    reference: a.reference,
    track: a.track as ApplicationTrack,
    ventureName: a.ventureName,
    pitch: a.pitch ?? "",
    status: a.status as ApplicationStatus,
    applicant: {
      name: a.applicant.name,
      accountType: a.applicant.accountType ?? null,
      institution: a.applicant.institution,
    },
    aiStatus: aiById.get(String(a._id)) ?? "disabled",
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  }));
  return {
    applications: rows,
    total,
    page: query.page,
    pageSize: ADMIN_APPLICATIONS_PAGE_SIZE,
    statusCounts: Object.fromEntries(counts.map((c) => [c._id, c.count])) as Partial<Record<ApplicationStatus, number>>,
  };
}

function assertOpen(application: ApplicationDocument) {
  if (isFinalApplicationStatus(application.status as ApplicationStatus)) {
    throw conflict(
      `This application is already ${APPLICATION_STATUS_LABELS[application.status as ApplicationStatus].toLowerCase()}`,
    );
  }
}

async function notifyApplicant(application: ApplicationDocument, title: string, body = "") {
  if (application.userId) {
    await notifications.notifyUser(application.userId, { type: "application_status", title, body, link: memberLink });
  }
}

// Opening a submitted application starts its review (the applicant can then no longer edit it).
export async function openApplication(admin: UserDocument, id: string) {
  const application = await findVisible(admin, id);
  if (application.status === "submitted") {
    application.status = "in_review";
    application.statusChangedAt = now();
    application.events.push({
      at: now(),
      action: "status",
      status: "in_review",
      by: admin.name,
      message: "Your application is being reviewed.",
    });
    await application.save();
    await notifyApplicant(application, `Your application for ${application.ventureName} is being reviewed`);
  }
  return getApplication(admin, id);
}

export async function setStatusAsAdmin(admin: UserDocument, id: string, input: AdminSetApplicationStatusInput) {
  const application = await findVisible(admin, id);
  assertOpen(application);
  application.status = input.status;
  application.statusChangedAt = now();
  application.events.push({
    at: now(),
    action: "status",
    status: input.status,
    by: admin.name,
    message: input.messageToApplicant,
    internalNote: input.internalNote,
  });
  await application.save();
  await notifyApplicant(
    application,
    `Your application for ${application.ventureName}: ${APPLICATION_STATUS_LABELS[input.status]}`,
    input.messageToApplicant.slice(0, 200),
  );
  return getApplication(admin, id);
}

export async function addAdminNote(admin: UserDocument, id: string, body: string) {
  const application = await findVisible(admin, id);
  application.events.push({ at: now(), action: "note", status: null, by: admin.name, message: "", internalNote: body });
  await application.save();
  return getApplication(admin, id);
}

export async function scheduleReviewMeeting(admin: UserDocument, id: string, input: CreateMeetingInput) {
  const application = await findVisible(admin, id);
  assertOpen(application);
  await createApplicationMeeting(
    admin,
    { _id: application._id, userId: application.userId ?? null, ventureName: application.ventureName },
    input,
  );
  application.status = "meeting_scheduled";
  application.statusChangedAt = now();
  application.events.push({
    at: now(),
    action: "meeting",
    status: "meeting_scheduled",
    by: admin.name,
    message: `A meeting has been scheduled: ${input.title}.`,
  });
  await application.save();
  return getApplication(admin, id);
}

export async function incubate(admin: UserDocument, id: string, input: IncubateApplicationInput) {
  const application = await findVisible(admin, id);
  assertOpen(application);
  const name = input.startupName || application.ventureName || "Untitled startup";
  const startup = await createStartupFromApplication(application, name);
  application.status = "incubated";
  application.statusChangedAt = now();
  application.startupId = startup._id;
  application.events.push({
    at: now(),
    action: "incubated",
    status: "incubated",
    by: admin.name,
    message:
      input.messageToApplicant || `Welcome to the CMRIT Incubation Centre! ${name} now has its own startup dashboard.`,
  });
  await application.save();

  const founder = await UserModel.findById(application.userId);
  if (founder) {
    await notifications.notifyUser(founder._id, {
      type: "startup_incubated",
      title: `${name} is now incubated at CMRIT 🎉`,
      body: "Open your startup dashboard to set up your team, mentors and feed profile.",
      link: `/startup/${startup.slug}`,
    });
    await sendNoticeEmail({
      to: founder.email,
      recipientName: founder.name,
      subject: `${name} is now incubated at CMRIT`,
      paragraphs: [
        `Congratulations! The CMRIT Incubation Centre has accepted ${name} for incubation.`,
        ...(input.messageToApplicant ? [input.messageToApplicant] : []),
        "Your startup dashboard is ready: invite your team, find a mentor, post weekly updates and set up how your startup appears on the public feed.",
      ],
      action: { label: "Open your startup dashboard", url: `${config.appUrl}/startup/${startup.slug}` },
    });
  }
  return { ...(await getApplication(admin, id)), startup: { id: String(startup._id), slug: startup.slug } };
}

export async function regenerateSummary(admin: UserDocument, id: string) {
  const application = await findVisible(admin, id);
  await requestApplicationSummary(
    application._id,
    application.track as ApplicationTrack,
    (application.answers ?? {}) as ApplicationAnswers,
    { force: true },
  );
  return getApplicationSummary(application._id);
}
