import { MENTORSHIP_STATES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// A mentor listed by the admin. The mentor acts from the account that has the same email.
const mentorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    photo: { type: String, default: "" },
    designation: { type: String, required: true },
    department: { type: String, default: "" },
    expertise: { type: [String], default: [] },
    bio: { type: String, default: "" },
    pastWork: { type: String, default: "" },
    links: { type: [{ label: String, url: String, _id: false }], default: [] },
    capacity: { type: Number, default: 3 },
    available: { type: Boolean, default: true },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);
mentorSchema.index({ archived: 1, name: 1 });

export type Mentor = InferSchemaType<typeof mentorSchema>;
export type MentorDocument = HydratedDocument<Mentor>;
export const MentorModel = model("Mentor", mentorSchema);

const mentorshipSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    mentorId: { type: Schema.Types.ObjectId, ref: "Mentor", required: true },
    state: { type: String, enum: MENTORSHIP_STATES, default: "requested" },
    note: { type: String, default: "" },
    responseNote: { type: String, default: "" },
    requestedById: { type: Schema.Types.ObjectId, required: true },
    requestedBy: { type: String, required: true },
    respondedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    endedBy: { type: String, default: "" },
    endReason: { type: String, default: "" },
  },
  { timestamps: true },
);
// At most one open (requested or accepted) mentorship per startup and mentor.
mentorshipSchema.index(
  { startupId: 1, mentorId: 1 },
  { unique: true, partialFilterExpression: { state: { $in: ["requested", "accepted"] } } },
);
mentorshipSchema.index({ mentorId: 1, state: 1 });
mentorshipSchema.index({ startupId: 1, state: 1 });

export type Mentorship = InferSchemaType<typeof mentorshipSchema>;
export type MentorshipDocument = HydratedDocument<Mentorship>;
export const MentorshipModel = model("Mentorship", mentorshipSchema);
