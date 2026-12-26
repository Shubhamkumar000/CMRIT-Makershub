import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// Results of AI work, one per subject and kind (an application's summary, a startup's mentor suggestions). The
// fingerprint is a hash of the input, so a result made from older input is never shown as current.
const insightSchema = new Schema(
  {
    kind: { type: String, enum: ["application_summary", "mentor_matches"], required: true },
    subjectId: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ["pending", "ready", "failed"], default: "pending" },
    fingerprint: { type: String, required: true },
    result: { type: Schema.Types.Mixed, default: null },
    model: { type: String, default: null },
    promptVersion: { type: Number, default: 1 },
    error: { type: String, default: "" },
    generatedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
insightSchema.index({ kind: 1, subjectId: 1 }, { unique: true });

export type Insight = InferSchemaType<typeof insightSchema>;
export type InsightDocument = HydratedDocument<Insight>;
export const InsightModel = model("Insight", insightSchema);
