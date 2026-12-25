import { SUPPORT_REQUEST_PRIORITIES, SUPPORT_REQUEST_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const updateSchema = new Schema({
  status: { type: String, required: true, enum: SUPPORT_REQUEST_STATUSES },
  note: { type: String, required: true },
  date: { type: Date, default: Date.now },
});

const supportRequestSchema = new Schema(
  {
    msmeId: { type: Schema.Types.ObjectId, ref: "MSME", required: true },
    category: { type: String, required: true },
    description: { type: String, required: true },
    expectedTimeline: { type: String, required: true },
    priority: { type: String, enum: SUPPORT_REQUEST_PRIORITIES, default: "medium" },
    status: { type: String, enum: SUPPORT_REQUEST_STATUSES, default: "Requested" },
    assignedTo: { type: String, default: "" },
    adminNotes: { type: String, default: "" },
    updates: [updateSchema],
    completedAt: { type: Date },
  },
  { timestamps: true },
);

supportRequestSchema.index({ msmeId: 1 });
supportRequestSchema.index({ status: 1 });

export type SupportRequest = InferSchemaType<typeof supportRequestSchema>;
export type SupportRequestDocument = HydratedDocument<SupportRequest>;
export const SupportRequestModel = model("SupportRequest", supportRequestSchema);
