import { ACTIONS, FAULT_TYPES, RECOMMENDATION_STATUSES, SEVERITIES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// One recommendation per (fault ticket, threatened booking or event). Its latest evaluation is kept in full; earlier
// ones are kept in brief (when the advice changed), with the admin's decision and, afterwards, what happened. That log
// is what the research's future work asks for: real downtime, accepted vs overridden decisions and their outcomes.

const subjectSchema = new Schema(
  {
    kind: { type: String, enum: ["booking", "event"], required: true },
    id: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    itemId: { type: Schema.Types.ObjectId, ref: "Inventory", required: true },
    itemName: { type: String, required: true },
    isRoom: { type: Boolean, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    purpose: { type: String, required: true },
    attendees: { type: Number, required: true },
    importance: { type: Number, required: true },
    ownerName: { type: String, default: "" },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reference: { type: String, default: "" },
  },
  { _id: false },
);

const recommendationSchema = new Schema(
  {
    ticketId: { type: Schema.Types.ObjectId, ref: "Ticket", required: true },
    ticketReference: { type: String, required: true },
    ticketTitle: { type: String, required: true },
    faultType: { type: String, enum: FAULT_TYPES, required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: RECOMMENDATION_STATUSES, default: "needs_decision" },
    subject: { type: subjectSchema, required: true },
    // The full latest evaluation (shared Evaluation type), stored as given.
    latest: { type: Schema.Types.Mixed, required: true },
    // Brief history: one entry each time the advice (action or target) changed.
    history: {
      type: [
        new Schema(
          {
            at: { type: Date, required: true },
            probabilityReady: { type: Number, required: true },
            recommended: { type: String, enum: ACTIONS, required: true },
            targetName: { type: String, default: null },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    decision: {
      type: new Schema(
        {
          action: { type: String, enum: ACTIONS, required: true },
          targetId: { type: Schema.Types.ObjectId, default: null },
          targetName: { type: String, default: null },
          followedRecommendation: { type: Boolean, required: true },
          // What the engine advised at the moment of the decision.
          recommended: { type: String, enum: ACTIONS, required: true },
          probabilityReady: { type: Number, required: true },
          reason: { type: String, default: "" },
          by: { type: String, required: true },
          byUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
          at: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    adviceChanged: { type: Boolean, default: false },
    closedReason: { type: String, default: "" },
    closedAt: { type: Date, default: null },
    // Recorded once the booking has started: was the repair done in time?
    outcome: {
      type: new Schema(
        { readyInTime: { type: Boolean, default: null }, recordedAt: { type: Date, required: true } },
        { _id: false },
      ),
      default: null,
    },
    nextCheckAt: { type: Date, default: null },
  },
  { timestamps: true, optimisticConcurrency: true },
);

recommendationSchema.index({ ticketId: 1, "subject.kind": 1, "subject.id": 1 }, { unique: true });
recommendationSchema.index({ status: 1, "subject.startsAt": 1 });
recommendationSchema.index({ "subject.id": 1 });

export type Recommendation = InferSchemaType<typeof recommendationSchema>;
export type RecommendationDocument = HydratedDocument<Recommendation>;
export const RecommendationModel = model("Recommendation", recommendationSchema);
