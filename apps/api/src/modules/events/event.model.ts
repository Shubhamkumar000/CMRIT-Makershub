import { EVENT_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const eventSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    // KNOWN ISSUE (Phase 3.5): free-text date/time, so sorting by `date` is alphabetical.
    date: { type: String, required: true },
    time: { type: String, required: true },
    venue: { type: String, required: true },
    image: { type: String, default: "" },
    organizer: { type: String, default: "CMRIT MakerSpace" },
    status: { type: String, enum: EVENT_STATUSES, default: "upcoming" },
    maxAttendees: { type: Number, default: 100 },
    currentAttendees: { type: Number, default: 0 },
  },
  { timestamps: true },
);

eventSchema.index({ date: 1 });
eventSchema.index({ status: 1 });

export type Event = InferSchemaType<typeof eventSchema>;
export type EventDocument = HydratedDocument<Event>;
export const EventModel = model("Event", eventSchema);
