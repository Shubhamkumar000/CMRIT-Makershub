import { TICKET_PRIORITIES, TICKET_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const actorSchema = new Schema(
  {
    id: { type: Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true },
    role: { type: String, enum: ["member", "admin", "system"], required: true },
  },
  { _id: false },
);

const commentSchema = new Schema(
  { author: { type: actorSchema, required: true }, body: { type: String, required: true } },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const historySchema = new Schema(
  {
    at: { type: Date, required: true },
    by: { type: actorSchema, required: true },
    action: { type: String, enum: ["created", "status", "assigned", "reopened", "auto-closed"], required: true },
    from: { type: String, default: null },
    to: { type: String, default: null },
  },
  { _id: false },
);

const ticketSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reporter: {
      type: new Schema(
        { name: { type: String, required: true }, email: { type: String, required: true } },
        { _id: false },
      ),
      required: true,
    },
    // Snapshot of the catalogue item; null when the issue is about something not in the catalogue.
    item: {
      type: new Schema(
        {
          id: { type: Schema.Types.ObjectId, ref: "Inventory", default: null },
          name: { type: String, required: true },
          category: { type: String, default: "" },
          location: { type: String, default: "" },
        },
        { _id: false },
      ),
      default: null,
    },
    location: { type: String, default: "" },
    title: { type: String, required: true },
    description: { type: String, required: true },
    photos: { type: [String], default: [] },
    status: { type: String, enum: TICKET_STATUSES, default: "open" },
    // Null until set by the admin (or, later, suggested by the recommendation engine).
    priority: { type: String, enum: [...TICKET_PRIORITIES, null], default: null },
    assignedTo: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    comments: { type: [commentSchema], default: [] },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true },
);

ticketSchema.index({ status: 1, createdAt: -1 });
ticketSchema.index({ status: 1, resolvedAt: 1 });
ticketSchema.index({ userId: 1, createdAt: -1 });
ticketSchema.index({ "item.id": 1 });

export type Ticket = InferSchemaType<typeof ticketSchema>;
export type TicketDocument = HydratedDocument<Ticket>;
export const TicketModel = model("Ticket", ticketSchema);
