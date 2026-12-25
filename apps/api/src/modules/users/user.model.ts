import { DEPARTMENTS, USER_ACCOUNT_TYPES, USER_ROLES, USER_STATUSES } from "@makershub/shared";
import { model, Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },

    // Who the person is. Null for accounts created before account types existed, until they complete their profile.
    accountType: { type: String, enum: USER_ACCOUNT_TYPES, default: null },
    // Extra capabilities on top of the account type (an account can hold several).
    roles: { type: [{ type: String, enum: USER_ROLES }], default: [] },
    status: { type: String, enum: USER_STATUSES, default: "active" },
    statusReason: { type: String, default: "" },
    statusChangedAt: { type: Date, default: null },

    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    // A new email address waiting for its verification link to be clicked.
    pendingEmail: { type: String, lowercase: true, trim: true, default: null },
    emailVerificationTokenHash: { type: String, default: null },
    emailVerificationExpires: { type: Date, default: null },

    phone: { type: String, trim: true },
    // Students
    usn: { type: String, trim: true, sparse: true },
    // Faculty
    department: { type: String, enum: DEPARTMENTS },
    hodName: { type: String, trim: true },
    // Visitors
    institution: { type: String, trim: true },
    place: { type: String, trim: true },
    visitPurpose: { type: String, trim: true },
    profileCompletedAt: { type: Date, default: null },

    // Kept in step with the account type; used to pre-fill bookings (pricing is reworked in Phase 3.3).
    isCmritStudent: { type: Boolean, default: false },

    // Lower-cased name, email, phone and profile details, for the admin's forgiving search.
    searchText: { type: String, default: "" },

    // One-time 6-digit codes for password reset/change (stored hashed).
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    resetPasswordAttempts: { type: Number, default: 0 },
    passwordChangedAt: { type: Date, default: null },

    // DEPRECATED: the single role from before account types ("student" | "admin" | "msme"). Read only to
    // migrate older accounts (see users/legacy.ts); removed by a later cleanup migration.
    role: { type: String },
    // DEPRECATED: never collected; kept for existing records.
    branch: { type: String, trim: true, sparse: true },
  },
  { timestamps: true },
);

userSchema.index({ accountType: 1 });
userSchema.index({ createdAt: -1, _id: -1 });
userSchema.index({ emailVerificationTokenHash: 1 }, { sparse: true });

// Keeps derived fields in step on every save. Services must update users with save(), not update queries.
userSchema.pre("save", function () {
  this.isCmritStudent = this.accountType === "student";
  this.searchText = [
    this.name,
    this.email,
    this.pendingEmail,
    this.phone,
    this.usn,
    this.department,
    this.hodName,
    this.institution,
    this.place,
    this.visitPurpose,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
});

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;
export const UserModel = model("User", userSchema);

export const isAdmin = (user: Pick<User, "accountType">) => user.accountType === "admin";
export const isProfileComplete = (user: Pick<User, "accountType">) => user.accountType != null;
