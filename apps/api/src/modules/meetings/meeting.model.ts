import { MEETING_CONTEXTS, MEETING_KINDS, MEETING_MODES, MEETING_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { actorSchema } from "../startups/startup-records.model.js";

const participantSchema = new Schema(
  {
    // A user id, or "admin" for the incubation centre.
    key: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, default: null },
    name: { type: String, required: true },
    role: { type: String, required: true },
  },
  { _id: false },
);

const noteSchema = new Schema(
  { author: { type: actorSchema, required: true }, body: { type: String, required: true } },
  { timestamps: true },
);

const meetingSchema = new Schema(
  {
    context: { type: String, enum: MEETING_CONTEXTS, required: true },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", default: null },
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", default: null },
    businessId: { type: Schema.Types.ObjectId, ref: "MSME", default: null },
    title: { type: String, required: true },
    kind: { type: String, enum: MEETING_KINDS, default: "other" },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 30 },
    mode: { type: String, enum: MEETING_MODES, default: "online" },
    link: { type: String, default: "" },
    location: { type: String, default: "" },
    agenda: { type: String, default: "" },
    status: { type: String, enum: MEETING_STATUSES, default: "scheduled" },
    participants: { type: [participantSchema], default: [] },
    createdBy: { type: actorSchema, required: true },
    notes: { type: [noteSchema], default: [] },
    // When the link was last sent to the participants.
    linkSentAt: { type: Date, default: null },
  },
  { timestamps: true },
);
meetingSchema.index({ startupId: 1, scheduledAt: -1 });
meetingSchema.index({ applicationId: 1, scheduledAt: -1 });
meetingSchema.index({ businessId: 1, scheduledAt: -1 });
meetingSchema.index({ "participants.userId": 1, scheduledAt: -1 });

export type Meeting = InferSchemaType<typeof meetingSchema>;
export type MeetingDocument = HydratedDocument<Meeting>;
export const MeetingModel = model("Meeting", meetingSchema);
