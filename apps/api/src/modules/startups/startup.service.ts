import {
  APPLICANT_TYPES,
  APPLICATION_STATUSES,
  isOneOf,
  VENTURE_STAGES,
  type PublishedCategory,
  type SubmitApplicationInput,
  type UpdateApplicationNotesInput,
  type UpdateApplicationPublishInput,
  type UpdateApplicationStatusInput,
} from "@makershub/shared";
import type { QueryFilter } from "mongoose";
import { notFound } from "../../lib/errors.js";
import { containsInsensitive } from "../../lib/regex.js";
import type { UserDocument } from "../users/user.model.js";
import { StartupApplicationModel, type StartupApplication } from "./startup-application.model.js";

// Fields exposed in the public startup directory. Never includes form answers or internal notes.
const PUBLIC_FIELDS = "applicationId publicProfile ventureStage applicantType createdAt";

type FormData = Record<string, Record<string, unknown> | undefined>;
const text = (value: unknown) => (typeof value === "string" ? value : "");

// KNOWN ISSUE (Phase 3.4): a random 5-digit suffix can collide, which fails the submission.
const generateApplicationId = (ventureStage: string) =>
  `CMRIT-${ventureStage.toUpperCase()}-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

export async function submitApplication(user: UserDocument | null | undefined, input: SubmitApplicationInput) {
  const form = input.formData as FormData;
  const applicantName = text(form.founderInformation?.name) || text(form.personalInfo?.name);
  const applicationId = generateApplicationId(input.ventureStage);

  await StartupApplicationModel.create({
    applicationId,
    user: user ? user.id : undefined,
    applicantType: input.applicantType,
    ventureStage: input.ventureStage,
    status: "Submitted",
    formData: input.formData,
    reviewHistory: [
      { status: "Submitted", note: "Application successfully received.", changedBy: applicantName || "Applicant" },
    ],
    // Pre-filled from the form so admins only need to review it before publishing.
    publicProfile: {
      startupName: text(form.startupBasics?.name) || text(form.ideaBasics?.title),
      founder: applicantName,
      sector: text(form.startupBasics?.tagline),
      shortDescription: text(form.startupBasics?.elevatorPitch) || text(form.ideaBasics?.elevatorPitch),
      currentStage: text(form.productStage?.currentStage) || (input.ventureStage === "idea" ? "Idea" : "Prototype"),
    },
  });

  return { applicationId, status: "Submitted" as const };
}

export const getLatestApplicationForUser = (user: UserDocument) =>
  StartupApplicationModel.findOne({ user: user.id }).sort({ createdAt: -1 });

export const listPublished = (category: PublishedCategory) =>
  StartupApplicationModel.find({ published: true, publishedCategory: category }).select(PUBLIC_FIELDS);

export async function getPublished(id: string) {
  const startup = await StartupApplicationModel.findOne({ _id: id, published: true }).select(PUBLIC_FIELDS);
  if (!startup) throw notFound("Startup not found or not published.");
  return startup;
}

export type AdminApplicationFilters = {
  search?: string;
  applicantType?: string;
  ventureStage?: string;
  status?: string;
};

export async function listApplications(filters: AdminApplicationFilters) {
  const query: QueryFilter<StartupApplication> = {};
  // A filter value outside the allowed list matches nothing, so it is answered without a query.
  if (filters.applicantType) {
    if (!isOneOf(APPLICANT_TYPES, filters.applicantType)) return [];
    query.applicantType = filters.applicantType;
  }
  if (filters.ventureStage) {
    if (!isOneOf(VENTURE_STAGES, filters.ventureStage)) return [];
    query.ventureStage = filters.ventureStage;
  }
  if (filters.status) {
    if (!isOneOf(APPLICATION_STATUSES, filters.status)) return [];
    query.status = filters.status;
  }
  if (filters.search) {
    const regex = containsInsensitive(filters.search);
    query.$or = [
      { applicationId: regex },
      { "publicProfile.startupName": regex },
      { "publicProfile.founder": regex },
      { "formData.founderInformation.name": regex },
      { "formData.personalInfo.name": regex },
    ];
  }
  return StartupApplicationModel.find(query).sort({ createdAt: -1 });
}

export async function getApplication(id: string) {
  const application = await StartupApplicationModel.findById(id).populate("user", "name email");
  if (!application) throw notFound("Application not found.");
  return application;
}

async function findApplicationOrThrow(id: string) {
  const application = await StartupApplicationModel.findById(id);
  if (!application) throw notFound("Application not found.");
  return application;
}

export async function updateStatus(id: string, admin: UserDocument, input: UpdateApplicationStatusInput) {
  const application = await findApplicationOrThrow(id);
  application.status = input.status;
  application.reviewHistory.push({
    status: input.status,
    note: input.note || `Status updated to ${input.status}.`,
    changedBy: admin.name || "Admin",
  });
  return application.save();
}

export async function updateNotes(id: string, input: UpdateApplicationNotesInput) {
  const application = await findApplicationOrThrow(id);
  if (input.adminNotes !== undefined) application.adminNotes = input.adminNotes;
  if (input.assignedTo !== undefined) application.assignedTo = input.assignedTo;
  return application.save();
}

export async function updatePublishing(id: string, input: UpdateApplicationPublishInput) {
  const application = await findApplicationOrThrow(id);
  if (input.published !== undefined) application.published = input.published;
  if (input.publishedCategory !== undefined) application.publishedCategory = input.publishedCategory;
  if (input.publicProfile !== undefined) {
    // Merge: fields not sent keep their current values.
    for (const [field, value] of Object.entries(input.publicProfile)) {
      if (value !== undefined) application.set(`publicProfile.${field}`, value);
    }
  }
  return application.save();
}
