/**
 * The task queue.
 *
 * Runs live in the TaskRun entity, so the queue survives a reload, a deploy or
 * a worker that never comes back. A claim is a conditional update: only a row
 * still marked `queued` can be taken, so two workers cannot claim the same task.
 * Every claim carries a lease, and an expired lease is what tells the system a
 * worker died.
 */

import { emitEvent } from "./events.server";
import { releaseProjectLock } from "./locks.server";

export const LEASE_MS = 90000;
export const MAX_WAITS = 12;
export const TERMINAL = ["completed", "failed", "cancelled", "stopped"];
export const ACTIVE = ["claimed", "running", "verifying"];

const iso = (ms = Date.now()) => new Date(ms).toISOString();

export async function enqueue(client, { ownerId, projectId, threadId, goal, payload, priority = 5, kind = "assistant", maxAttempts = 3 }) {
  return client.entities.TaskRun.create({
    owner_id: ownerId,
    project_id: projectId,
    thread_id: threadId,
    kind,
    goal: String(goal ?? "").slice(0, 2000),
    priority,
    status: "queued",
    attempts: 1,
    max_attempts: maxAttempts,
    waits: 0,
    available_at: iso(),
    payload,
  });
}

/** Takes the highest-priority run that is ready, or null when the queue is empty. */
export async function claimNext(client, { ownerId } = {}) {
  const query = { status: "queued", ...(ownerId ? { owner_id: ownerId } : {}) };
  const page = await client.entities.TaskRun.filter(query, { sort: "priority", limit: 25 });
  const now = Date.now();
  const ready = (page.items ?? [])
    .filter((run) => !run.available_at || new Date(run.available_at).getTime() <= now)
    .sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || new Date(a.created_date) - new Date(b.created_date));

  const next = ready[0];
  if (!next) return null;

  const token = `${next.id}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}`;
  await client.entities.TaskRun.updateMany(
    { id: next.id, status: "queued" },
    {
      $set: {
        status: "claimed",
        lease_owner: token,
        lease_expires_at: iso(Date.now() + LEASE_MS),
        heartbeat_at: iso(),
        started_at: iso(),
      },
    }
  );

  const claimed = await client.entities.TaskRun.get(next.id);
  return claimed?.lease_owner === token ? { run: claimed, token } : null;
}

export async function requeue(client, run, { delayMs = 0, reason = "", countWait = false, nextAttempt = false } = {}) {
  await client.entities.TaskRun.update(run.id, {
    status: "queued",
    available_at: iso(Date.now() + delayMs),
    lease_owner: "",
    lease_expires_at: null,
    waits: countWait ? (run.waits ?? 0) + 1 : run.waits ?? 0,
    attempts: nextAttempt ? (run.attempts ?? 1) + 1 : run.attempts ?? 1,
    ...(reason ? { summary: reason.slice(0, 300) } : {}),
  });
}

export async function heartbeat(client, runId) {
  await client.entities.TaskRun
    .update(runId, { lease_expires_at: iso(Date.now() + LEASE_MS), heartbeat_at: iso() })
    .catch(() => null);
}

/**
 * Recovery: any active run whose lease ran out had its worker disappear. It is
 * queued again (keeping its checkpoint) or failed once attempts are used up.
 */
export async function sweepStale(client, { ownerId } = {}) {
  const page = await client.entities.TaskRun.filter(
    { ...(ownerId ? { owner_id: ownerId } : {}), status: { $in: ACTIVE } },
    { limit: 50 }
  );
  const recovered = [];

  for (const run of page.items ?? []) {
    if (run.lease_expires_at && new Date(run.lease_expires_at).getTime() > Date.now()) continue;
    await releaseProjectLock(client, run.lock_id, "The worker lease expired.");
    const canRetry = (run.attempts ?? 1) < (run.max_attempts ?? 3) && (run.waits ?? 0) < MAX_WAITS;

    await emitEvent(
      client,
      run,
      canRetry ? "retry" : "failed",
      canRetry ? "The worker stopped, so the task is queued again" : "The worker stopped and the attempts are used up",
      canRetry ? "It resumes from its last checkpoint." : "Nothing more will run for this task."
    );

    if (canRetry) {
      await requeue(client, run, { nextAttempt: true, reason: "Worker stopped; resuming from the last checkpoint." });
    } else {
      await client.entities.TaskRun.update(run.id, {
        status: "failed",
        error_code: "WORKER_LOST",
        summary: "The worker stopped and the attempts are used up.",
        finished_at: iso(),
        lease_owner: "",
      });
    }
    recovered.push(run.id);
  }

  return recovered;
}

export async function cancel(client, runId, reason = "Cancelled by the owner.") {
  const run = await client.entities.TaskRun.get(runId);
  if (TERMINAL.includes(run.status)) return run;
  await releaseProjectLock(client, run.lock_id, "Run cancelled.");
  const updated = await client.entities.TaskRun.update(runId, {
    status: "cancelled",
    summary: reason,
    finished_at: iso(),
    lease_owner: "",
  });
  await emitEvent(client, run, "cancelled", "Task cancelled", reason);
  return updated;
}

/** Puts a failed or stopped run back in the queue. */
export async function reopen(client, runId) {
  const run = await client.entities.TaskRun.get(runId);
  return client.entities.TaskRun.update(runId, {
    status: "queued",
    attempts: 1,
    waits: 0,
    error_code: "",
    summary: "",
    available_at: iso(),
    lease_owner: "",
    lease_expires_at: null,
    finished_at: null,
  });
}