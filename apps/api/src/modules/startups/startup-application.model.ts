import { APPLICANT_TYPES, APPLICATION_STATUSES, PUBLISHED_CATEGORIES, VENTURE_STAGES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const startupApplicationSchema = new Schema(
  {
    // `unique` creates the index; a second schema.index() on this path was a duplicate and is removed.
    applicationId: { type: String, required: true, unique: true, trim: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: false },
    applicantType: { type: String, required: true, enum: APPLICANT_TYPES },
    ventureStage: { type: String, required: true, enum: VENTURE_STAGES },
    status: { type: String, required: true, enum: APPLICATION_STATUSES, default: "Submitted" },
    adminNotes: { type: String, default: "" },
    assignedTo: { type: String, default: "" },
    reviewHistory: [
      {
        status: { type: String, required: true },
        note: { type: String, default: "" },
        changedBy: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    published: { type: Boolean, default: false },
    publishedCategory: { type: String, enum: PUBLISHED_CATEGORIES, default: "Student" },
    publicProfile: {
      logo: { type: String, default: "" },
      startupName: { type: String, default: "" },
      founder: { type: String, default: "" },
      sector: { type: String, default: "" },
      shortDescription: { type: String, default: "" },
      problem: { type: String, default: "" },
      solution: { type: String, default: "" },
      website: { type: String, default: "" },
      socialLinks: [{ type: String }],
      currentStage: { type: String, default: "" },
      incubationInfo: { type: String, default: "" },
    },
    formData: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

startupApplicationSchema.index({ status: 1 });
startupApplicationSchema.index({ published: 1 });
startupApplicationSchema.index({ applicantType: 1 });
startupApplicationSchema.index({ ventureStage: 1 });

export type StartupApplication = InferSchemaType<typeof startupApplicationSchema>;
export type StartupApplicationDocument = HydratedDocument<StartupApplication>;
export const StartupApplicationModel = model("StartupApplication", startupApplicationSchema);
