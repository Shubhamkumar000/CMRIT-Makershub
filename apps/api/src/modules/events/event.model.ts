import { EVENT_MODES, EVENT_STATUSES, EVENT_TYPES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const eventSchema = new Schema(
  {
    slug: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: EVENT_TYPES, default: "Other" },
    summary: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    photos: { type: [String], default: [] },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    mode: { type: String, enum: EVENT_MODES, default: "in_person" },
    venue: { type: String, default: "" },
    // The MakerSpace room it uses (members can't book that room while the event runs).
    roomId: { type: Schema.Types.ObjectId, ref: "Inventory", default: null },
    roomName: { type: String, default: "" },
    expectedAttendance: { type: Number, default: null, min: 1 },
    description: { type: String, default: "" },
    prizes: { type: String, default: "" },
    eligibility: { type: String, default: "" },
    teamSize: { type: String, default: "" },
    contactName: { type: String, default: "" },
    contactInfo: { type: String, default: "" },
    registrationUrl: { type: String, default: "" },
    registrationDeadline: { type: Date, default: null },
    results: { type: String, default: "" },
    status: { type: String, enum: EVENT_STATUSES, default: "draft" },
    publishedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

eventSchema.index({ status: 1, startsAt: 1 });
eventSchema.index({ roomId: 1, startsAt: 1 });
// Partial: events from the older form have no slug until migration 004 converts them.
eventSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { slug: { $type: "string" } } });

export type Event = InferSchemaType<typeof eventSchema>;
export type EventDocument = HydratedDocument<Event>;
export const EventModel = model("Event", eventSchema);
