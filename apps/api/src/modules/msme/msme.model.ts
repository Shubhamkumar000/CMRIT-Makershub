import {
  BUSINESS_STATUSES,
  EMPLOYEE_RANGES,
  ENTERPRISE_CATEGORIES,
  MAJOR_ACTIVITIES,
  MSME_APPLICATION_STATUSES,
  MSME_SUPPORT_OPTIONS,
  ORGANISATION_TYPES,
  SUPPORT_REQUEST_PRIORITIES,
  SUPPORT_REQUEST_STATUSES,
  TURNOVER_RANGES,
} from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// The business details shared by a request to connect and an onboarded business.
const businessFields = {
  businessName: { type: String, required: true, trim: true },
  udyamNumber: { type: String, required: true, uppercase: true, trim: true },
  organisationType: { type: String, enum: [...ORGANISATION_TYPES, null], default: null },
  enterpriseCategory: { type: String, enum: [...ENTERPRISE_CATEGORIES, null], default: null },
  majorActivity: { type: String, enum: [...MAJOR_ACTIVITIES, null], default: null },
  industry: { type: String, default: "" },
  yearEstablished: { type: Number, default: null },
  employees: { type: String, enum: [...EMPLOYEE_RANGES, null], default: null },
  turnover: { type: String, enum: [...TURNOVER_RANGES, null], default: null },
  gstin: { type: String, default: "" },
  website: { type: String, default: "" },
  city: { type: String, default: "" },
  state: { type: String, default: "" },
  address: { type: String, default: "" },
  productsServices: { type: String, default: "" },
  description: { type: String, default: "" },
  contactName: { type: String, required: true, trim: true },
  designation: { type: String, default: "" },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, default: "" },
};

const eventSchema = new Schema(
  {
    at: { type: Date, required: true },
    action: { type: String, required: true },
    by: { type: String, required: true },
    // Sent to the business (by email).
    message: { type: String, default: "" },
    // Admins only.
    note: { type: String, default: "" },
  },
  { _id: false },
);

// "Connect your business": sent by anyone, reviewed by the admin.
const msmeApplicationSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    ...businessFields,
    supportOptions: { type: [{ type: String, enum: MSME_SUPPORT_OPTIONS }], default: [] },
    supportDetails: { type: String, default: "" },
    howHeard: { type: String, default: "" },
    status: { type: String, enum: MSME_APPLICATION_STATUSES, default: "new" },
    events: { type: [eventSchema], default: [] },
    businessId: { type: Schema.Types.ObjectId, ref: "MSME", default: null },
    // The invitation link (only its hash is stored).
    inviteTokenHash: { type: String, default: null },
    inviteSentAt: { type: Date, default: null },
    // Whether the last invitation email actually went out (false: email not set up or sending failed).
    inviteEmailSent: { type: Boolean, default: null },
    inviteExpiresAt: { type: Date, default: null },
    inviteAcceptedAt: { type: Date, default: null },
    // Account that already existed when the business applied (older onboarding), if any.
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, optimisticConcurrency: true },
);
msmeApplicationSchema.index({ status: 1, createdAt: -1 });
msmeApplicationSchema.index({ udyamNumber: 1 });
msmeApplicationSchema.index({ inviteTokenHash: 1 }, { sparse: true });
export type MsmeApplication = InferSchemaType<typeof msmeApplicationSchema>;
export type MsmeApplicationDocument = HydratedDocument<MsmeApplication>;
export const MsmeApplicationModel = model("MsmeApplication", msmeApplicationSchema);

// An onboarded MSME partner. Kept in the collection the older MSME model used (migration 004 converts it).
const businessSchema = new Schema(
  {
    reference: { type: String, required: true },
    ...businessFields,
    status: { type: String, enum: BUSINESS_STATUSES, default: "active" },
    applicationId: { type: Schema.Types.ObjectId, ref: "MsmeApplication", default: null },
    // The account that runs the business dashboard (set when the invitation is accepted).
    ownerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    adminNotes: { type: String, default: "" },
    onboardedAt: { type: Date, required: true },
    messagesReadUpTo: {
      business: { type: Schema.Types.ObjectId, default: null },
      admin: { type: Schema.Types.ObjectId, default: null },
    },
    lastMessageId: { type: Schema.Types.ObjectId, default: null },
    lastMessageSide: { type: String, enum: ["business", "admin", null], default: null },
    searchText: { type: String, default: "" },
  },
  { timestamps: true, collection: "msmes" },
);
businessSchema.index({ ownerId: 1 });
businessSchema.index({ status: 1, onboardedAt: -1 });
businessSchema.index({ udyamNumber: 1 });
businessSchema.pre("save", function () {
  this.searchText = [this.businessName, this.udyamNumber, this.contactName, this.email, this.industry, this.city]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
});
export type Business = InferSchemaType<typeof businessSchema>;
export type BusinessDocument = HydratedDocument<Business>;
export const BusinessModel = model("MSME", businessSchema);

// "Resources needed": a business asks; the admin approves and records what was provided.
const supportRequestSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "MSME", required: true },
    category: { type: String, enum: MSME_SUPPORT_OPTIONS, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    neededBy: { type: String, default: "" },
    priority: { type: String, enum: SUPPORT_REQUEST_PRIORITIES, default: "medium" },
    status: { type: String, enum: SUPPORT_REQUEST_STATUSES, default: "requested" },
    assignedTo: { type: String, default: "" },
    provided: { type: String, default: "" },
    history: {
      type: [
        {
          at: { type: Date, required: true },
          status: { type: String, default: null },
          by: { type: String, required: true },
          message: { type: String, default: "" },
          _id: false,
        },
      ],
      default: [],
    },
    comments: {
      type: [
        new Schema(
          {
            authorName: { type: String, required: true },
            role: { type: String, enum: ["business", "admin"], required: true },
            body: { type: String, required: true },
          },
          { timestamps: true },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);
supportRequestSchema.index({ businessId: 1, createdAt: -1 });
supportRequestSchema.index({ status: 1, createdAt: -1 });
export type SupportRequest = InferSchemaType<typeof supportRequestSchema>;
export type SupportRequestDocument = HydratedDocument<SupportRequest>;
export const SupportRequestModel = model("SupportRequest", supportRequestSchema);

// The thread between a business and the incubation centre.
const businessMessageSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "MSME", required: true },
    side: { type: String, enum: ["business", "admin"], required: true },
    authorName: { type: String, required: true },
    authorId: { type: Schema.Types.ObjectId, default: null },
    body: { type: String, required: true },
  },
  { timestamps: true },
);
businessMessageSchema.index({ businessId: 1, createdAt: -1 });
export const BusinessMessageModel = model("BusinessMessage", businessMessageSchema);
