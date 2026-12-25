import type {
  AdminLoginInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "@makershub/shared";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../../config/env.js";
import { randomSixDigitCode, safeEqual, sha256Hex } from "../../lib/crypto.js";
import { AppError, badRequest, conflict, forbidden, unauthorized } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { sendPasswordResetEmail } from "../../lib/mailer.js";
import { UserModel, type UserDocument } from "../users/user.model.js";

const BCRYPT_ROUNDS = 10;
const TOKEN_TTL = "7d";
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

export const GENERIC_RESET_REQUEST_MESSAGE =
  "If an account exists for this email, a password reset code has been sent to it.";
const INVALID_RESET_CODE_MESSAGE = "Invalid or expired password reset code";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const signToken = (user: UserDocument) =>
  jwt.sign({ userId: user._id, role: user.role }, config.jwtSecret, { expiresIn: TOKEN_TTL });

export async function register(input: RegisterInput) {
  const email = normalizeEmail(input.email);

  // The admin email is reserved: an account registered with it could later be promoted to admin.
  if (email === config.admin.email || (await UserModel.exists({ email }))) {
    throw badRequest("Email already registered");
  }

  const isCmritStudent = Boolean(input.usn && input.branch);
  const user = await UserModel.create({
    name: input.name,
    email,
    password: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    role: "student",
    phone: input.phone,
    usn: isCmritStudent ? input.usn : undefined,
    branch: isCmritStudent ? input.branch : undefined,
    isCmritStudent,
  });

  return { user, token: signToken(user) };
}

// Students and MSME users. Admin credentials come from ADMIN_PASSWORD, so admins must use adminLogin.
export async function login(input: LoginInput) {
  const user = await UserModel.findOne({ email: normalizeEmail(input.email) });
  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw unauthorized("Invalid credentials");
  }
  if (user.role === "admin") {
    throw forbidden("Administrators must sign in through the admin login page.");
  }
  return { user, token: signToken(user) };
}

export async function adminLogin(input: AdminLoginInput) {
  const { username: adminUsername, email: adminEmail, password: adminPassword } = config.admin;
  const normalizedInput = input.username.trim().toLowerCase();

  const usernameMatches = normalizedInput === adminEmail || normalizedInput === adminUsername.toLowerCase();
  // Always compare the password so timing does not reveal whether the username matched.
  const passwordMatches = safeEqual(input.password, adminPassword);
  if (!usernameMatches || !passwordMatches) {
    throw unauthorized("Invalid admin credentials");
  }

  let admin = await UserModel.findOne({ email: adminEmail });
  if (!admin) {
    admin = await UserModel.create({
      name: adminUsername || "Administrator",
      email: adminEmail,
      password: await bcrypt.hash(adminPassword, BCRYPT_ROUNDS),
      role: "admin",
    });
  } else if (admin.role !== "admin") {
    // Never promote an existing non-admin account: whoever registered it would gain admin access.
    logger.error({ email: adminEmail }, "Admin login refused: the admin email belongs to a non-admin account");
    throw conflict("Admin account conflict. Contact the system maintainer.");
  } else if (!(await bcrypt.compare(adminPassword, admin.password))) {
    // Keep the stored hash in step with ADMIN_PASSWORD so an old password stops working everywhere.
    admin.password = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);
    await admin.save();
  }

  return { user: admin, token: signToken(admin) };
}

// Always resolves the same way, so this cannot be used to discover which emails have accounts.
export async function requestPasswordReset(input: ForgotPasswordInput) {
  const user = await UserModel.findOne({ email: normalizeEmail(input.email) });
  if (!user || user.role === "admin") return;

  const resetCode = randomSixDigitCode();
  user.resetPasswordToken = sha256Hex(resetCode);
  user.resetPasswordExpires = new Date(Date.now() + RESET_CODE_TTL_MS);
  user.resetPasswordAttempts = 0;
  await user.save();

  try {
    await sendPasswordResetEmail(user.email, resetCode, user.name);
  } catch (error) {
    // The code itself is never logged.
    logger.error({ err: error, userId: user.id }, "Failed to send password reset email");
  }
}

export async function resetPassword(input: ResetPasswordInput) {
  const email = normalizeEmail(input.email);

  // Count the attempt atomically before checking the code, so parallel guesses cannot exceed the limit.
  const user = await UserModel.findOneAndUpdate(
    {
      email,
      role: { $ne: "admin" },
      resetPasswordToken: { $ne: null },
      resetPasswordExpires: { $gt: new Date() },
      resetPasswordAttempts: { $lt: MAX_RESET_ATTEMPTS },
    },
    { $inc: { resetPasswordAttempts: 1 } },
    { returnDocument: "after" },
  );
  if (!user?.resetPasswordToken) {
    throw badRequest(INVALID_RESET_CODE_MESSAGE);
  }

  if (!safeEqual(sha256Hex(input.token), user.resetPasswordToken)) {
    if ((user.resetPasswordAttempts ?? 0) >= MAX_RESET_ATTEMPTS) {
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;
      await user.save();
      throw new AppError(400, "Too many incorrect attempts. Please request a new reset code.", "RESET_LOCKED");
    }
    throw badRequest(INVALID_RESET_CODE_MESSAGE);
  }

  user.password = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  user.resetPasswordAttempts = 0;
  await user.save();
}
