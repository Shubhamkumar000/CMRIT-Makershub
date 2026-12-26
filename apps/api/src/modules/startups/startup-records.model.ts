import { BUDGET_KINDS, CONNECT_STATUSES, MILESTONE_STATUSES, UPDATE_TYPES } from "@makershub/shared";
import { model, Schema, type InferSchemaType } from "mongoose";

// Everything a startup records over time. Each record points at its startup.

export const actorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, default: null },
    name: { type: String, required: true },
    role: {
      type: String,
      enum: ["founder", "cofounder", "member", "mentor", "admin", "applicant", "partner"],
      required: true,
    },
  },
  { _id: false },
);

const commentSchema = new Schema(
  { author: { type: actorSchema, required: true }, body: { type: String, required: true } },
  { timestamps: true },
);

// Weekly updates and monthly reviews (required), and an optional daily log. One per period.
const progressUpdateSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    type: { type: String, enum: UPDATE_TYPES, required: true },
    // Monday of the week, the month (YYYY-MM) or the day.
    period: { type: String, required: true },
    fields: { type: Schema.Types.Mixed, required: true },
    author: { type: actorSchema, required: true },
    comments: { type: [commentSchema], default: [] },
  },
  { timestamps: true, minimize: false },
);
progressUpdateSchema.index({ startupId: 1, type: 1, period: 1 }, { unique: true });
progressUpdateSchema.index({ startupId: 1, createdAt: -1 });
export type ProgressUpdate = InferSchemaType<typeof progressUpdateSchema>;
export const ProgressUpdateModel = model("ProgressUpdate", progressUpdateSchema);

const milestoneSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    targetDate: { type: String, default: "" },
    status: { type: String, enum: MILESTONE_STATUSES, default: "planned" },
    doneAt: { type: Date, default: null },
  },
  { timestamps: true },
);
milestoneSchema.index({ startupId: 1, targetDate: 1 });
export const MilestoneModel = model("Milestone", milestoneSchema);

// Money the startup received and spent, kept by the team for its own record (the centre gives no money).
const budgetEntrySchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    kind: { type: String, enum: BUDGET_KINDS, required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    party: { type: String, default: "" },
    note: { type: String, default: "" },
    receiptUrl: { type: String, default: "" },
    addedBy: { type: actorSchema, required: true },
  },
  { timestamps: true },
);
budgetEntrySchema.index({ startupId: 1, date: -1 });
export type BudgetEntry = InferSchemaType<typeof budgetEntrySchema>;
export const BudgetEntryModel = model("BudgetEntry", budgetEntrySchema);

// The thread between a startup's team and the incubation centre.
const startupMessageSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    side: { type: String, enum: ["startup", "admin"], required: true },
    author: { type: actorSchema, required: true },
    body: { type: String, required: true },
  },
  { timestamps: true },
);
startupMessageSchema.index({ startupId: 1, createdAt: -1 });
export const StartupMessageModel = model("StartupMessage", startupMessageSchema);

// "Say something to the founder" from the public feed. The founder contacts the person outside the platform.
const connectRequestSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true },
    wantsToJoin: { type: Boolean, required: true },
    wantsToMentor: { type: Boolean, required: true },
    contact: {
      name: { type: String, required: true },
      institution: { type: String, required: true },
      designation: { type: String, required: true },
      place: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: true },
    },
    status: { type: String, enum: CONNECT_STATUSES, default: "new" },
  },
  { timestamps: true },
);
connectRequestSchema.index({ startupId: 1, createdAt: -1 });
connectRequestSchema.index({ senderId: 1, createdAt: -1 });
export const ConnectRequestModel = model("ConnectRequest", connectRequestSchema);
