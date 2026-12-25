import { BUSINESS_STAGES, BUSINESS_TYPES, MSME_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const msmeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    businessName: { type: String, required: true, trim: true },
    founderName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    udyamNumber: { type: String, required: true, trim: true },
    registrationDate: { type: Date, required: true },
    businessType: { type: String, required: true, enum: BUSINESS_TYPES },
    sector: { type: String, required: true, trim: true },
    productService: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    businessStage: { type: String, required: true, enum: BUSINESS_STAGES },
    supportRequired: [{ type: String }],
    supportDescription: { type: String },
    documents: { type: String, default: "" },
    status: { type: String, enum: MSME_STATUSES, default: "Under Review" },
    referenceId: { type: String, required: true, unique: true, trim: true },
  },
  { timestamps: true },
);

msmeSchema.index({ userId: 1 });
msmeSchema.index({ status: 1 });

export type Msme = InferSchemaType<typeof msmeSchema>;
export type MsmeDocument = HydratedDocument<Msme>;
export const MsmeModel = model("MSME", msmeSchema);
