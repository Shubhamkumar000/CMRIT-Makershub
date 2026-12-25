import mongoose, { type ClientSession } from "mongoose";

// Runs `work` in a MongoDB transaction: everything it writes with `session` is saved together or not at all.
// Transient conflicts with concurrent transactions are retried by the driver. Needs a replica set (MongoDB Atlas
// always is one; tests use a single-member replica set).
export const runInTransaction = <T>(work: (session: ClientSession) => Promise<T>): Promise<T> =>
  mongoose.connection.transaction(work);

// MongoDB duplicate-key error, optionally on a specific index key.
export function isDuplicateKeyError(error: unknown, key?: string): boolean {
  const err = error as { code?: number; keyPattern?: Record<string, unknown> } | null;
  if (err?.code !== 11000) return false;
  return key === undefined || (err.keyPattern !== undefined && key in err.keyPattern);
}
