import { randomSixDigitCode, safeEqual, sha256Hex } from "../../lib/crypto.js";
import { AppError, badRequest } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { sendPasswordCodeEmail } from "../../lib/mailer.js";
import { UserModel, type UserDocument } from "../users/user.model.js";

const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60 * 1000;
const INVALID_CODE_MESSAGE = "Invalid or expired code";

// Creates a one-time 6-digit code (stored hashed) and emails it. Used for password reset and change.
export async function issuePasswordCode(user: UserDocument, purpose: "reset" | "change") {
  // At most one email a minute per account: the code sent a moment ago is still valid.
  if (user.resetPasswordExpires && user.resetPasswordExpires.getTime() - CODE_TTL_MS > Date.now() - RESEND_AFTER_MS) {
    return true;
  }
  const code = randomSixDigitCode();
  user.resetPasswordToken = sha256Hex(code);
  user.resetPasswordExpires = new Date(Date.now() + CODE_TTL_MS);
  user.resetPasswordAttempts = 0;
  await user.save();
  try {
    return await sendPasswordCodeEmail(user.email, code, user.name, purpose);
  } catch (error) {
    // The code itself is never logged.
    logger.error({ err: error, userId: user.id }, "Failed to send password code email");
    return false;
  }
}

// Checks a code for the user matching `filter`, counting the attempt atomically so parallel guesses cannot
// exceed the limit. Returns the user (with the code cleared) on success; throws otherwise.
export async function consumePasswordCode(filter: { email: string } | { _id: unknown }, code: string) {
  const user = await UserModel.findOneAndUpdate(
    {
      ...filter,
      // Never the admin account (also covers accounts still using the deprecated `role` field).
      accountType: { $ne: "admin" },
      role: { $ne: "admin" },
      resetPasswordToken: { $ne: null },
      resetPasswordExpires: { $gt: new Date() },
      resetPasswordAttempts: { $lt: MAX_ATTEMPTS },
    },
    { $inc: { resetPasswordAttempts: 1 } },
    { returnDocument: "after" },
  );
  if (!user?.resetPasswordToken) throw badRequest(INVALID_CODE_MESSAGE);

  if (!safeEqual(sha256Hex(code.trim()), user.resetPasswordToken)) {
    if (user.resetPasswordAttempts >= MAX_ATTEMPTS) {
      user.resetPasswordToken = null;
      user.resetPasswordExpires = null;
      await user.save();
      throw new AppError(400, "Too many incorrect attempts. Please request a new code.", "CODE_LOCKED");
    }
    throw badRequest(INVALID_CODE_MESSAGE);
  }

  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  user.resetPasswordAttempts = 0;
  return user;
}
