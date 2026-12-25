import { type AdminLoginInput, type LoginInput, type RegisterInput, type ResetPasswordInput } from "@makershub/shared";
import bcrypt from "bcryptjs";
import { config } from "../../config/env.js";
import { safeEqual, sha256Hex } from "../../lib/crypto.js";
import { AppError, badRequest, conflict, forbidden, unauthorized } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { accountBlocked } from "../../middleware/auth.js";
import { issueEmailVerification } from "../users/email-verification.js";
import { upgradeLegacyAccount } from "../users/legacy.js";
import { UserModel, type UserDocument } from "../users/user.model.js";
import { consumePasswordCode, issuePasswordCode } from "./password-code.js";
import { createSession, revokeAllSessions, type SessionMeta } from "./session.service.js";

export const BCRYPT_ROUNDS = 10;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const isAdminAccount = (user: UserDocument) => user.accountType === "admin" || user.role === "admin";

const emailNotVerified = () =>
  new AppError(403, "Verify your email address first. Check your inbox for the link.", "EMAIL_NOT_VERIFIED");

// True if the address belongs to an account (or is waiting to be confirmed by one), or is reserved.
export async function isEmailTaken(email: string, exceptUserId?: unknown) {
  if (email === config.admin.email) return true;
  return Boolean(
    await UserModel.exists({
      $or: [{ email }, { pendingEmail: email }],
      ...(exceptUserId ? { _id: { $ne: exceptUserId } } : {}),
    }),
  );
}

export async function register(input: RegisterInput) {
  if (await isEmailTaken(input.email)) {
    throw badRequest("An account with this email already exists");
  }

  const user = new UserModel({
    name: input.name,
    email: input.email,
    password: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    accountType: input.accountType,
    phone: input.phone,
    profileCompletedAt: new Date(),
    ...(input.accountType === "student" && { usn: input.usn }),
    ...(input.accountType === "faculty" && { department: input.department, hodName: input.hodName }),
    ...(input.accountType === "visitor" && {
      institution: input.institution,
      place: input.place,
      visitPurpose: input.visitPurpose,
    }),
  });
  await user.save();

  const verificationEmailSent = await issueEmailVerification(user);
  return { user, verificationEmailSent };
}

export async function verifyEmail(token: string) {
  const user = await UserModel.findOne({
    emailVerificationTokenHash: sha256Hex(token),
    emailVerificationExpires: { $gt: new Date() },
  });
  if (!user) throw badRequest("This verification link is invalid or has expired. Request a new one.");

  if (user.pendingEmail) {
    if (await isEmailTaken(user.pendingEmail, user._id)) {
      throw badRequest("This email address is now used by another account.");
    }
    user.email = user.pendingEmail;
    user.pendingEmail = null;
  }
  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpires = null;
  await user.save();
  return user;
}

// Always resolves the same way, so it cannot be used to discover which emails have accounts.
export async function resendVerification(email: string) {
  const normalized = normalizeEmail(email);
  const user = await UserModel.findOne({ $or: [{ email: normalized }, { pendingEmail: normalized }] });
  if (!user || isAdminAccount(user)) return;
  const needsVerification = user.pendingEmail === normalized || (user.email === normalized && !user.emailVerified);
  if (needsVerification) await issueEmailVerification(user);
}

export async function login(input: LoginInput, meta: SessionMeta) {
  const user = await UserModel.findOne({ email: normalizeEmail(input.email) });
  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw unauthorized("Invalid email or password");
  }
  // Checked only after the password, so these answers never reveal anything to someone guessing.
  if (isAdminAccount(user)) throw forbidden("Administrators must sign in through the admin login page.");
  if (user.status === "blocked") throw accountBlocked();
  if (config.requireEmailVerification && !user.emailVerified) throw emailNotVerified();

  if (upgradeLegacyAccount(user)) await user.save();
  const { token } = await createSession(user._id, meta);
  return { user, token };
}

export async function adminLogin(input: AdminLoginInput, meta: SessionMeta) {
  const { username: adminUsername, email: adminEmail, password: adminPassword } = config.admin;
  const normalizedInput = input.username.trim().toLowerCase();

  const usernameMatches = normalizedInput === adminEmail || normalizedInput === adminUsername.toLowerCase();
  // Always compare the password so timing does not reveal whether the username matched.
  const passwordMatches = safeEqual(input.password, adminPassword);
  if (!usernameMatches || !passwordMatches) throw unauthorized("Invalid admin credentials");

  let admin = await UserModel.findOne({ email: adminEmail });
  if (!admin) {
    admin = new UserModel({
      name: adminUsername || "Administrator",
      email: adminEmail,
      password: await bcrypt.hash(adminPassword, BCRYPT_ROUNDS),
      accountType: "admin",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    });
    await admin.save();
  } else if (!isAdminAccount(admin)) {
    // Never promote an existing non-admin account: whoever registered it would gain admin access.
    logger.error({ email: adminEmail }, "Admin login refused: the admin email belongs to a non-admin account");
    throw conflict("Admin account conflict. Contact the system maintainer.");
  } else {
    let changed = upgradeLegacyAccount(admin);
    // Keep the stored hash in step with ADMIN_PASSWORD so an old password stops working everywhere.
    if (!(await bcrypt.compare(adminPassword, admin.password))) {
      admin.password = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);
      changed = true;
    }
    if (changed) await admin.save();
  }

  const { token } = await createSession(admin._id, meta);
  return { user: admin, token };
}

// Always resolves the same way, so it cannot be used to discover which emails have accounts.
export async function requestPasswordReset(email: string) {
  const user = await UserModel.findOne({ email: normalizeEmail(email) });
  if (!user || isAdminAccount(user) || user.status === "blocked") return;
  await issuePasswordCode(user, "reset");
}

export async function resetPassword(input: ResetPasswordInput) {
  const user = await consumePasswordCode({ email: normalizeEmail(input.email) }, input.token);
  user.password = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  user.passwordChangedAt = new Date();
  await user.save();
  // A reset means the password may have been known to someone else: end every session.
  await revokeAllSessions(user._id);
}
