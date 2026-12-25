import { NOTIFICATION_TYPES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const NOTIFICATION_RETENTION_DAYS = 90;

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, default: "system" },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    link: { type: String, default: null },
    read: { type: Boolean, default: false },
    // MongoDB deletes the notification at this time (TTL index), so old ones do not pile up.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, _id: -1 });
notificationSchema.index({ userId: 1, read: 1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type Notification = InferSchemaType<typeof notificationSchema>;
export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationModel = model("Notification", notificationSchema);
