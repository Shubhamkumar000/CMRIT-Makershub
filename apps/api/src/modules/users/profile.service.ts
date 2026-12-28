import {
  CMRIT_EMAIL_REQUIRED_MESSAGE,
  isCmritEmail,
  requiresCmritEmail,
  type AccountType,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from "@makershub/shared";
import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { config } from "../../config/env.js";
import { AppError, badRequest, forbidden } from "../../lib/errors.js";
import { BCRYPT_ROUNDS, isEmailTaken } from "../auth/auth.service.js";
import { consumePasswordCode, issuePasswordCode } from "../auth/password-code.js";
import { revokeAllSessions } from "../auth/session.service.js";
import { issueEmailVerification } from "./email-verification.js";
import { isAdmin, UserModel, type UserDocument } from "./user.model.js";

const TYPE_SPECIFIC_FIELDS = ["usn", "department", "hodName", "institution", "place", "visitPurpose"] as const;

const assertNotAdmin = (user: UserDocument) => {
  if (isAdmin(user)) throw forbidden("The admin account is managed through the server configuration.");
};

// Replaces the profile. Also completes the profile of accounts created before account types existed.
// The email address is changed separately (changeEmail), because it has to be verified.
export async function updateProfile(user: UserDocument, input: UpdateProfileInput) {
  assertNotAdmin(user);
  if (input.email !== user.email) {
    throw badRequest("To change your email address, use the change email option.");
  }
  // The schema checked the domain of the email in the request; this is the account's actual email.
  if (requiresCmritEmail(input.accountType) && !isCmritEmail(user.email)) {
    throw badRequest(`${CMRIT_EMAIL_REQUIRED_MESSAGE}. Change your email address first.`);
  }

  user.name = input.name;
  user.phone = input.phone;
  user.accountType = input.accountType;
  for (const field of TYPE_SPECIFIC_FIELDS) user.set(field, undefined);
  if (input.accountType === "student") user.usn = input.usn;
  if (input.accountType === "faculty") {
    user.department = input.department;
    user.hodName = input.hodName;
  }
  if (input.accountType === "visitor") {
    user.institution = input.institution;
    user.place = input.place;
    user.visitPurpose = input.visitPurpose;
  }
  user.profileCompletedAt ??= new Date();
  await user.save();
  return user;
}

// When verification is required, the new address only replaces the old one once its link is clicked.
// Otherwise it replaces it straight away, marked unverified, and a verification link is still sent.
export async function changeEmail(user: UserDocument, newEmail: string) {
  assertNotAdmin(user);
  const email = newEmail.trim().toLowerCase();
  if (email === user.email) throw badRequest("This is already your email address.");
  if (user.accountType && requiresCmritEmail(user.accountType as AccountType) && !isCmritEmail(email)) {
    throw badRequest(`${CMRIT_EMAIL_REQUIRED_MESSAGE}: student and faculty accounts need a college email.`);
  }
  if (await isEmailTaken(email, user._id)) throw badRequest("An account with this email already exists");

  if (config.requireEmailVerification) {
    user.pendingEmail = email;
  } else {
    user.email = email;
    user.pendingEmail = null;
    user.emailVerified = false;
    user.emailVerifiedAt = null;
  }
  const verificationEmailSent = await issueEmailVerification(user);
  return { user, pending: config.requireEmailVerification, verificationEmailSent };
}

export async function requestPasswordChangeCode(user: UserDocument) {
  assertNotAdmin(user);
  if (!config.email.enabled) {
    throw badRequest("Email is not set up yet. Change your password using your current password.");
  }
  if (!(await issuePasswordCode(user, "change"))) {
    throw new AppError(502, "We couldn't send the email just now. Try again in a minute.", "EMAIL_FAILED");
  }
}

// With email set up, the emailed code proves it's the account owner; otherwise the current password does.
// Every other session is logged out afterwards.
export async function changePassword(
  user: UserDocument,
  input: ChangePasswordInput,
  currentSessionId?: Types.ObjectId,
) {
  assertNotAdmin(user);
  let account: UserDocument;
  if (config.email.enabled) {
    if (!input.code) throw badRequest("Enter the code we emailed you");
    account = await consumePasswordCode({ _id: user._id }, input.code);
  } else {
    // req.user is loaded without the password hash, so read it here.
    const withPassword = await UserModel.findById(user._id);
    if (
      !input.currentPassword ||
      !withPassword ||
      !(await bcrypt.compare(input.currentPassword, withPassword.password))
    ) {
      throw badRequest("Current password is incorrect");
    }
    account = withPassword;
  }

  account.password = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  account.passwordChangedAt = new Date();
  await account.save();
  await revokeAllSessions(account._id, currentSessionId);
}
