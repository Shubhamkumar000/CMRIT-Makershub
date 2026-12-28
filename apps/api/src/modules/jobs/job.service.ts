import { model, Schema, type InferSchemaType } from "mongoose";
import { config } from "../../config/env.js";
import { now } from "../../lib/clock.js";
import { logger } from "../../lib/logger.js";

// A small background-job queue kept in MongoDB. Work that calls slow outside services (the AI summary) is queued so
// requests never wait for it and nothing is lost if a call fails or the server restarts: a job is retried with
// back-off and picked up again after a crash, because a running job's lock expires.
//
// The free hosting plan puts the API to sleep when idle, so there is no always-on worker: jobs run right after they
// are queued (while the request's process is awake), every few seconds while the API is awake, and whenever someone
// asks for a result that is still pending.

export const JOB_TYPES = ["application_summary", "mentor_matches", "recommendation_recheck"] as const;
export type JobType = (typeof JOB_TYPES)[number];

const MAX_ATTEMPTS = 3;
// Longer than the slowest AI call (two-minute timeout plus the SDK's retries), so a job is never run twice at once.
const LOCK_MS = 10 * 60 * 1000;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 25 * 60_000];
const WORKER_INTERVAL_MS = 10_000;

const jobSchema = new Schema(
  {
    type: { type: String, enum: JOB_TYPES, required: true },
    // One live job per key: queueing the same work again (e.g. the answers changed) refreshes the queued job.
    key: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued" },
    attempts: { type: Number, default: 0 },
    runAfter: { type: Date, required: true },
    lockedUntil: { type: Date, default: null },
    lastError: { type: String, default: "" },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
jobSchema.index({ key: 1 }, { unique: true });
jobSchema.index({ status: 1, runAfter: 1 });
// Finished jobs are removed after 30 days.
jobSchema.index({ finishedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export type Job = InferSchemaType<typeof jobSchema> & { _id: unknown };
export const JobModel = model("Job", jobSchema);

type Handler = (payload: Record<string, unknown>, attempt: number) => Promise<void>;
// Called when a job has failed for the last time, so the owner can record the failure.
type FailureHandler = (payload: Record<string, unknown>, error: string) => Promise<void>;
const handlers = new Map<JobType, { run: Handler; onFailure?: FailureHandler }>();

export const registerJobHandler = (type: JobType, run: Handler, onFailure?: FailureHandler) => {
  handlers.set(type, { run, onFailure });
};

// Queues (or re-queues) a job, to run now or at `runAfter`, and starts working on due jobs in the background.
export async function enqueueJob(type: JobType, key: string, payload: Record<string, unknown>, runAfter?: Date) {
  await JobModel.updateOne(
    { key },
    {
      $set: {
        type,
        payload,
        status: "queued",
        attempts: 0,
        runAfter: runAfter ?? now(),
        lockedUntil: null,
        lastError: "",
      },
      $unset: { finishedAt: "" },
    },
    { upsert: true },
  );
  if (!runAfter || runAfter <= now()) kickJobs();
}

// Takes the next due job, locking it so no other process runs it at the same time.
async function claimNextJob() {
  const at = now();
  return JobModel.findOneAndUpdate(
    {
      $or: [
        { status: "queued", runAfter: { $lte: at } },
        { status: "running", lockedUntil: { $lte: at } },
      ],
    },
    { $set: { status: "running", lockedUntil: new Date(at.getTime() + LOCK_MS) }, $inc: { attempts: 1 } },
    { sort: { runAfter: 1 }, returnDocument: "after" },
  );
}

async function runJob(job: NonNullable<Awaited<ReturnType<typeof claimNextJob>>>) {
  const handler = handlers.get(job.type as JobType);
  const payload = (job.payload ?? {}) as Record<string, unknown>;
  try {
    if (!handler) throw new Error(`No handler for job type ${job.type}`);
    await handler.run(payload, job.attempts);
    await JobModel.updateOne(
      { _id: job._id, lockedUntil: job.lockedUntil },
      { $set: { status: "done", finishedAt: now(), lockedUntil: null, lastError: "" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const final = job.attempts >= MAX_ATTEMPTS;
    logger.warn({ err: error, type: job.type, key: job.key, attempt: job.attempts, final }, "Background job failed");
    await JobModel.updateOne(
      { _id: job._id, lockedUntil: job.lockedUntil },
      final
        ? { $set: { status: "failed", finishedAt: now(), lockedUntil: null, lastError: message.slice(0, 500) } }
        : {
            $set: {
              status: "queued",
              lockedUntil: null,
              lastError: message.slice(0, 500),
              runAfter: new Date(now().getTime() + RETRY_DELAYS_MS[job.attempts - 1]!),
            },
          },
    );
    if (final) await handler?.onFailure?.(payload, message).catch(() => undefined);
  }
}

// Runs every job that is due, one at a time. Returns how many ran. Safe to call from several places at once.
export async function runDueJobs(limit = 20): Promise<number> {
  let count = 0;
  while (count < limit) {
    const job = await claimNextJob();
    if (!job) break;
    await runJob(job);
    count += 1;
  }
  return count;
}

let draining: Promise<unknown> | null = null;
// Starts working through due jobs in the background (at most one drain at a time per process). Not in tests, which
// call runDueJobs() directly so they control the timing.
export function kickJobs() {
  if (config.isTest || draining) return;
  draining = runDueJobs()
    .catch((error) => logger.error({ err: error }, "Job worker failed"))
    .finally(() => {
      draining = null;
    });
}

export function startJobWorker() {
  if (!config.jobWorker) return () => undefined;
  const timer = setInterval(kickJobs, WORKER_INTERVAL_MS);
  timer.unref();
  kickJobs();
  return () => clearInterval(timer);
}
