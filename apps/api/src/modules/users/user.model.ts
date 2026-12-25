import { USER_ROLES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    role: { type: String, enum: USER_ROLES, default: "student" },
    phone: { type: String, trim: true },
    // `sparse` also creates a sparse index on these paths (existing production indexes).
    usn: { type: String, trim: true, sparse: true },
    branch: { type: String, trim: true, sparse: true },
    isCmritStudent: { type: Boolean, default: false },
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    resetPasswordAttempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

userSchema.index({ role: 1 });

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;
export const UserModel = model("User", userSchema);
