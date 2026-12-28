import { model, Schema } from "mongoose";

// Platform settings the admin edits from the admin panel, one document per group ("booking", "repair_estimates").
const settingsSchema = new Schema(
  {
    _id: { type: String, required: true },
    cmritDiscountPercent: { type: Number, min: 0, max: 100 },
    closedWeekdays: { type: [Number], default: undefined },
    closedDates: { type: [String], default: undefined },
    // "repair_estimates": the admin's starting guess per fault type, in working hours ({ PROJECTOR: 2, ... }).
    typicalHours: { type: Schema.Types.Mixed, default: undefined },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, versionKey: false },
);

export const SettingsModel = model("Settings", settingsSchema);
