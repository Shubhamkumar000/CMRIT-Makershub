import { NOTIFICATION_TYPES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true },
    // KNOWN ISSUE (Phase 3.1): required, so notifications not tied to a ticket cannot be saved.
    ticketId: { type: Schema.Types.ObjectId, ref: "Ticket", required: true },
    read: { type: Boolean, default: false },
    type: { type: String, enum: NOTIFICATION_TYPES, default: "system" },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1 });
notificationSchema.index({ read: 1 });
notificationSchema.index({ createdAt: 1 });

export type Notification = InferSchemaType<typeof notificationSchema>;
export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationModel = model("Notification", notificationSchema);
