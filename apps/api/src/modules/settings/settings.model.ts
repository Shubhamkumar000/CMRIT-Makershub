import { model, Schema } from "mongoose";

// Platform settings the admin edits from the admin panel, one document per group (only "booking" for now).
const settingsSchema = new Schema(
  {
    _id: { type: String, required: true },
    cmritDiscountPercent: { type: Number, min: 0, max: 100 },
    closedWeekdays: { type: [Number], default: undefined },
    closedDates: { type: [String], default: undefined },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, versionKey: false },
);

export const SettingsModel = model("Settings", settingsSchema);
