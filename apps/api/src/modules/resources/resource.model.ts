import { RESOURCE_CATEGORIES, RESOURCE_STATUSES, RESOURCE_TYPES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const resourceSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    shortDescription: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    category: { type: String, required: true, enum: RESOURCE_CATEGORIES },
    type: { type: String, required: true, enum: RESOURCE_TYPES },
    tags: [{ type: String, trim: true }],
    fileUrl: { type: String, default: "" },
    externalUrl: { type: String, default: "" },
    videoUrl: { type: String, default: "" },
    thumbnail: { type: String, default: "" },
    author: { type: String, default: "" },
    organization: { type: String, default: "" },
    status: { type: String, enum: RESOURCE_STATUSES, default: "Draft" },
    featured: { type: Boolean, default: false },
    views: { type: Number, default: 0 },
    downloads: { type: Number, default: 0 },
  },
  { timestamps: true },
);

resourceSchema.index({ status: 1 });
resourceSchema.index({ category: 1 });
resourceSchema.index({ featured: 1 });
resourceSchema.index({ type: 1 });

export type Resource = InferSchemaType<typeof resourceSchema>;
export type ResourceDocument = HydratedDocument<Resource>;
export const ResourceModel = model("Resource", resourceSchema);
