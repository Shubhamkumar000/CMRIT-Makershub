import crypto from "node:crypto";
import type { Types } from "mongoose";
import { config } from "../../config/env.js";
import { sha256Hex } from "../../lib/crypto.js";
import { UserModel } from "../users/user.model.js";
import { SessionModel } from "./session.model.js";

// Sliding expiry is refreshed at most this often, to avoid a database write on every request.
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export type SessionMeta = { userAgent?: string; ip?: string };

export async function createSession(userId: Types.ObjectId, meta: SessionMeta = {}) {
  const token = crypto.randomBytes(32).toString("base64url");
  const session = await SessionModel.create({
    userId,
    tokenHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + config.sessionTtlMs),
    userAgent: (meta.userAgent ?? "").slice(0, 300),
    ip: meta.ip ?? "",
  });
  return { token, session };
}

// The session and its user for a cookie token, or null if unknown or expired.
export async function resolveSession(token: string) {
  const session = await SessionModel.findOne({ tokenHash: sha256Hex(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;

  const user = await UserModel.findById(session.userId).select("-password");
  if (!user) return null;

  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    session.lastSeenAt = new Date();
    session.expiresAt = new Date(Date.now() + config.sessionTtlMs);
    await session.save();
  }
  return { session, user };
}

export const revokeSession = (sessionId: Types.ObjectId) => SessionModel.deleteOne({ _id: sessionId });

// Ends every session of a user, optionally keeping the one making the request.
export const revokeAllSessions = (userId: Types.ObjectId, exceptSessionId?: Types.ObjectId) =>
  SessionModel.deleteMany({ userId, ...(exceptSessionId && { _id: { $ne: exceptSessionId } }) });
