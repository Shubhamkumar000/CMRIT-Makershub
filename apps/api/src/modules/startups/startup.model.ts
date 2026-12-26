import {
  FEED_STATUSES,
  INVITE_STATUSES,
  MEDIA_KINDS,
  MEMBER_ROLES,
  STARTUP_STAGES,
  STARTUP_STATUSES,
} from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const mediaSchema = new Schema(
  {
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    url: { type: String, required: true },
    posterUrl: { type: String, default: "" },
    duration: { type: Number, default: null },
  },
  { _id: false },
);

// What the public sees on the feed and the startup's page. Edited by the team from the dashboard.
const profileSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: "" },
    logo: { type: String, default: "" },
    about: { type: String, default: "" },
    problem: { type: String, default: "" },
    solution: { type: String, default: "" },
    stage: { type: String, enum: STARTUP_STAGES, default: "Idea" },
    sector: { type: String, default: "" },
    foundedOn: { type: String, default: "" },
    website: { type: String, default: "" },
    links: { type: [{ label: String, url: String, _id: false }], default: [] },
    extraSections: { type: [{ heading: String, body: String, _id: false }], default: [] },
    media: { type: [mediaSchema], default: [] },
  },
  { _id: false },
);

const feedSchema = new Schema(
  {
    status: { type: String, enum: FEED_STATUSES, default: "draft" },
    // The team took it off the feed for now.
    founderHidden: { type: Boolean, default: false },
    // The admin took it off the feed; only the admin can put it back.
    adminHidden: { type: Boolean, default: false },
    adminHiddenReason: { type: String, default: "" },
    rejectionReason: { type: String, default: "" },
    submittedAt: { type: Date, default: null },
    approvedAt: { type: Date, default: null },
    // Last profile change while live, for ordering the feed by activity.
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const discontinueRequestSchema = new Schema(
  {
    reason: { type: String, required: true },
    requestedById: { type: Schema.Types.ObjectId, required: true },
    requestedBy: { type: String, required: true },
    requestedAt: { type: Date, required: true },
  },
  { _id: false },
);

const startupSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    status: { type: String, enum: STARTUP_STATUSES, default: "incubating" },
    statusReason: { type: String, default: "" },
    statusChangedAt: { type: Date, default: null },
    applicationId: { type: Schema.Types.ObjectId, ref: "Application", default: null },
    // The founder's account. Null for a startup the admin added before its founder joined.
    founderId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    // Founders shown on the feed when nobody has joined yet (startups added by the admin).
    listedFounders: {
      type: [
        {
          name: { type: String, required: true },
          kind: { type: String, enum: ["student", "faculty", "other"], required: true },
          institution: { type: String, default: "" },
          _id: false,
        },
      ],
      default: [],
    },
    source: { type: String, enum: ["application", "admin"], default: "application" },
    profile: { type: profileSchema, required: true },
    feed: { type: feedSchema, required: true, default: () => ({}) },
    discontinueRequest: { type: discontinueRequestSchema, default: null },
    adminNotes: { type: String, default: "" },
    // What the founders want from a mentor (mentor suggestions use it).
    mentorNeeds: { type: String, default: "" },
    // The most recent week (Monday, YYYY-MM-DD) with a weekly update, for the "update overdue" filter.
    lastWeeklyPeriod: { type: String, default: null },
    lastMonthlyPeriod: { type: String, default: null },
    // The newest message each side has seen (message ids increase over time).
    messagesReadUpTo: {
      startup: { type: Schema.Types.ObjectId, default: null },
      admin: { type: Schema.Types.ObjectId, default: null },
    },
    lastMessageId: { type: Schema.Types.ObjectId, default: null },
    lastMessageSide: { type: String, enum: ["startup", "admin", null], default: null },
    incubatedAt: { type: Date, required: true },
    // Lower-cased name, tagline, sector and founder name, for search.
    searchText: { type: String, default: "" },
  },
  { timestamps: true },
);
startupSchema.index({ status: 1, "feed.status": 1, "feed.updatedAt": -1 });
startupSchema.index({ founderId: 1 });
// One startup per application, even if Incubate is clicked twice.
startupSchema.index(
  { applicationId: 1 },
  { unique: true, partialFilterExpression: { applicationId: { $type: "objectId" } } },
);
startupSchema.index({ createdAt: -1 });

export type Startup = InferSchemaType<typeof startupSchema>;
export type StartupDocument = HydratedDocument<Startup>;
export const StartupModel = model("Startup", startupSchema);

// Who is on a startup's team. Membership is what gives access to the startup dashboard.
const memberSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: MEMBER_ROLES, required: true },
    title: { type: String, default: "" },
    joinedAt: { type: Date, required: true },
  },
  { timestamps: true },
);
memberSchema.index({ startupId: 1, userId: 1 }, { unique: true });
memberSchema.index({ userId: 1 });

export type StartupMember = InferSchemaType<typeof memberSchema>;
export const StartupMemberModel = model("StartupMember", memberSchema);

// An invitation to join a team, addressed to an email. Whoever logs in with that email sees it and can accept.
const inviteSchema = new Schema(
  {
    startupId: { type: Schema.Types.ObjectId, ref: "Startup", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: MEMBER_ROLES, required: true },
    title: { type: String, default: "" },
    status: { type: String, enum: INVITE_STATUSES, default: "pending" },
    invitedById: { type: Schema.Types.ObjectId, required: true },
    invitedBy: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
inviteSchema.index({ email: 1, status: 1 });
inviteSchema.index({ startupId: 1, status: 1 });

export type StartupInvite = InferSchemaType<typeof inviteSchema>;
export const StartupInviteModel = model("StartupInvite", inviteSchema);
