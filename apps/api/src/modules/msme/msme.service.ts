import type {
  CreateSupportRequestInput,
  OnboardMsmeInput,
  UpdateMsmeInput,
  UpdateSupportRequestInput,
} from "@makershub/shared";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import * as notifications from "../notifications/notification.service.js";
import { isAdmin, UserModel, type UserDocument } from "../users/user.model.js";
import { MsmeModel, type MsmeDocument } from "./msme.model.js";
import { SupportRequestModel } from "./support-request.model.js";

const USER_SUMMARY_FIELDS = "name email phone";

// Fields an MSME owner may edit. Admins may additionally change the review status.
const OWNER_EDITABLE_FIELDS = [
  "businessName",
  "founderName",
  "email",
  "phone",
  "udyamNumber",
  "registrationDate",
  "businessType",
  "sector",
  "productService",
  "description",
  "businessStage",
  "supportRequired",
  "supportDescription",
  "documents",
] as const satisfies readonly (keyof UpdateMsmeInput)[];

const generateReferenceId = () => `CMRIT-MSME-${Date.now().toString(36).toUpperCase()}`;

const isOwner = (msme: Pick<MsmeDocument, "userId">, user: UserDocument) => String(msme.userId) === String(user._id);

async function findMsmeOrThrow(id: string) {
  const msme = await MsmeModel.findById(id);
  if (!msme) throw notFound("MSME not found.");
  return msme;
}

export async function onboard(user: UserDocument, input: OnboardMsmeInput) {
  if (await MsmeModel.exists({ userId: user._id })) {
    throw badRequest("You have already connected an MSME to this account.");
  }

  const supportRequired = input.supportRequired ?? [];
  const msme = await MsmeModel.create({
    userId: user._id,
    businessName: input.businessName,
    founderName: input.founderName,
    email: input.email,
    phone: input.phone,
    udyamNumber: input.udyamNumber,
    registrationDate: input.registrationDate,
    businessType: input.businessType,
    sector: input.sector,
    productService: input.productService,
    description: input.description,
    businessStage: input.businessStage,
    supportRequired,
    supportDescription: input.supportDescription || "",
    documents: input.documents || "",
    status: "Under Review",
    referenceId: generateReferenceId(),
  });

  // An account can hold several roles: the user stays a student/faculty/visitor and also becomes an MSME owner.
  await UserModel.updateOne({ _id: user._id }, { $addToSet: { roles: "msme" } });

  if (supportRequired.length > 0) {
    await SupportRequestModel.insertMany(
      supportRequired.map((category) => ({
        msmeId: msme._id,
        category,
        description: input.supportDescription || `Initial support requested for ${category} during onboarding.`,
        expectedTimeline: "Under Review",
        priority: "medium",
        status: "Requested",
        updates: [{ status: "Requested", note: "Support request submitted during MSME onboarding." }],
      })),
    );
  }

  await notifications.notifyAdmins({
    type: "msme_created",
    title: `New MSME onboarding: ${input.businessName}`,
    body: `${input.founderName} · ${input.sector}`,
    link: "/admin/dashboard?tab=msme",
  });

  return msme;
}

export const listAllMsmes = () => MsmeModel.find().populate("userId", USER_SUMMARY_FIELDS).sort({ createdAt: -1 });

export async function getOwnProfile(user: UserDocument) {
  const msme = await MsmeModel.findOne({ userId: user._id });
  if (!msme) throw notFound("MSME profile not found for this account.");
  return msme;
}

export async function getMsme(id: string, user: UserDocument) {
  const msme = await MsmeModel.findById(id).populate<{ userId: UserDocument }>("userId", USER_SUMMARY_FIELDS);
  if (!msme) throw notFound("MSME not found.");
  if (!isAdmin(user) && String(msme.userId._id) !== String(user._id)) throw forbidden("Access denied.");
  return msme;
}

export async function updateMsme(id: string, user: UserDocument, input: UpdateMsmeInput) {
  const msme = await findMsmeOrThrow(id);
  if (!isAdmin(user) && !isOwner(msme, user)) throw forbidden("Access denied.");

  const allowedFields: readonly (keyof UpdateMsmeInput)[] = isAdmin(user)
    ? [...OWNER_EDITABLE_FIELDS, "status"]
    : OWNER_EDITABLE_FIELDS;
  const updates = Object.fromEntries(
    allowedFields.filter((field) => input[field] !== undefined).map((field) => [field, input[field]]),
  );
  if (Object.keys(updates).length === 0) throw badRequest("No editable fields provided.");

  return MsmeModel.findByIdAndUpdate(id, updates, { returnDocument: "after", runValidators: true });
}

export async function createSupportRequest(msmeId: string, user: UserDocument, input: CreateSupportRequestInput) {
  const msme = await findMsmeOrThrow(msmeId);
  if (!isOwner(msme, user)) throw forbidden("Access denied.");

  return SupportRequestModel.create({
    msmeId: msme._id,
    category: input.category,
    description: input.description,
    expectedTimeline: input.expectedTimeline,
    priority: input.priority || "medium",
    status: "Requested",
    updates: [{ status: "Requested", note: `New support request submitted for ${input.category}.` }],
  });
}

export async function listSupportRequests(msmeId: string, user: UserDocument) {
  const msme = await findMsmeOrThrow(msmeId);
  if (!isAdmin(user) && !isOwner(msme, user)) throw forbidden("Access denied.");
  return SupportRequestModel.find({ msmeId }).sort({ createdAt: -1 });
}

export async function getSupportRequest(requestId: string, user: UserDocument) {
  const request = await SupportRequestModel.findById(requestId).populate<{
    msmeId: MsmeDocument & { userId: UserDocument };
  }>({ path: "msmeId", populate: { path: "userId", select: USER_SUMMARY_FIELDS } });
  if (!request) throw notFound("Support request not found.");
  if (!isAdmin(user) && String(request.msmeId.userId._id) !== String(user._id)) throw forbidden("Access denied.");
  return request;
}

export async function updateSupportRequest(requestId: string, input: UpdateSupportRequestInput) {
  const request = await SupportRequestModel.findById(requestId);
  if (!request) throw notFound("Support request not found.");

  const oldStatus = request.status;
  const statusChanged = Boolean(input.status) && input.status !== oldStatus;
  if (statusChanged && input.status) {
    request.status = input.status;
    if (input.status === "Completed") request.completedAt = new Date();
  }
  if (input.assignedTo !== undefined) request.assignedTo = input.assignedTo;
  if (input.adminNotes !== undefined) request.adminNotes = input.adminNotes;

  if (statusChanged || input.timelineNote) {
    request.updates.push({
      status: request.status,
      note: input.timelineNote || `Request status updated from ${oldStatus} to ${request.status}.`,
    });
  }
  await request.save();

  const msme = await MsmeModel.findById(request.msmeId).select("userId");
  if (msme) {
    await notifications.notifyUser(msme.userId, {
      type: "support_status_updated",
      title: `Support request update: ${request.category}`,
      body: `Status is now "${request.status}".`,
      link: "/msme/dashboard",
    });
  }

  return request;
}
