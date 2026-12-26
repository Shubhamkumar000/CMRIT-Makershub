import { APPLICATION_STATUSES, APPLICATION_TRACKS } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const eventSchema = new Schema(
  {
    at: { type: Date, required: true },
    action: {
      type: String,
      enum: ["submitted", "edited", "status", "meeting", "incubated", "withdrawn", "note"],
      required: true,
    },
    status: { type: String, enum: [...APPLICATION_STATUSES, null], default: null },
    by: { type: String, required: true },
    // Shown to the applicant.
    message: { type: String, default: "" },
    // Admins only.
    internalNote: { type: String, default: "" },
  },
  { _id: false },
);

// The applicant as they were when they applied (their account may change or be removed later).
const applicantSchema = new Schema(
  {
    name: { type: String, default: "" },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    accountType: { type: String, default: null },
    institution: { type: String, default: "" },
  },
  { _id: false },
);

// An incubation application ("I have a startup" or "I have an idea"). Kept in the collection the older
// StartupApplication model used; migration 003 converts the older documents in place.
const applicationSchema = new Schema(
  {
    reference: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    applicant: { type: applicantSchema, required: true, default: () => ({}) },
    track: { type: String, enum: APPLICATION_TRACKS, required: true },
    formVersion: { type: Number, default: 1 },
    answers: { type: Schema.Types.Mixed, default: {} },
    // Copied from the answers for lists and search.
    ventureName: { type: String, default: "" },
    pitch: { type: String, default: "" },
    status: { type: String, enum: APPLICATION_STATUSES, default: "submitted" },
    statusChangedAt: { type: Date, default: null },
    events: { type: [eventSchema], default: [] },
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", default: null },
    // Converted from the older form (anonymous applications have no account).
    legacy: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "startupapplications", minimize: false },
);

// Partial: documents from the older form have no reference until migration 003 converts them.
applicationSchema.index(
  { reference: 1 },
  { unique: true, partialFilterExpression: { reference: { $type: "string" } } },
);
applicationSchema.index({ userId: 1, createdAt: -1 });
applicationSchema.index({ status: 1, createdAt: -1 });
applicationSchema.index({ createdAt: -1 });

export type Application = InferSchemaType<typeof applicationSchema>;
export type ApplicationDocument = HydratedDocument<Application>;
export const ApplicationModel = model("Application", applicationSchema);
