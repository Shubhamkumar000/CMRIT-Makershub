import crypto from "node:crypto";
import { config } from "../../config/env.js";
import { sha256Hex } from "../../lib/crypto.js";
import { logger } from "../../lib/logger.js";
import { sendVerificationEmail } from "../../lib/mailer.js";
import type { UserDocument } from "./user.model.js";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;

// Issues a fresh verification link for the user's pending email (if any) or current email, and emails it.
// The caller saves the user. Returns whether an email was sent.
export async function issueEmailVerification(user: UserDocument): Promise<boolean> {
  // At most one email a minute per account: the link sent a moment ago still works.
  if (
    user.emailVerificationExpires &&
    user.emailVerificationExpires.getTime() - VERIFICATION_TTL_MS > Date.now() - RESEND_AFTER_MS &&
    !user.isModified("pendingEmail") &&
    !user.isModified("email")
  ) {
    return true;
  }
  const token = crypto.randomBytes(32).toString("base64url");
  user.emailVerificationTokenHash = sha256Hex(token);
  user.emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
  await user.save();

  const link = `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  try {
    return await sendVerificationEmail(user.pendingEmail ?? user.email, link, user.name);
  } catch (error) {
    logger.error({ err: error, userId: user.id }, "Failed to send verification email");
    return false;
  }
}
