/**
 * Project locks.
 *
 * A lock is a lease, not a flag: it carries an expiry, so a worker that dies
 * cannot keep a project blocked forever. Taking a free lock is a conditional
 * update (the filter only matches a released or expired lease), which makes two
 * workers racing for the same project resolve to one winner. When no lock row
 * exists yet, the row that was created first wins and the loser releases its own.
 */

const TTL_MS = 120000;
const nowIso = () => new Date().toISOString();
const live = (lock) => Boolean(lock?.holder) && lock?.expires_at && new Date(lock.expires_at) > new Date();

export async function acquireProjectLock(sb, projectId, { holder, runId }) {
  const existing = (await sb.entities.ProjectLock.filter({ project_id: projectId }, { sort: "created_date", limit: 10 }))
    .items ?? [];

  const busy = existing.find(live);
  if (busy) return { ok: false, holder: busy.holder, runId: busy.run_id };

  const expires_at = new Date(Date.now() + TTL_MS).toISOString();

  for (const lock of existing) {
    await sb.entities.ProjectLock.updateMany(
      { id: lock.id, $or: [{ holder: "" }, { expires_at: { $lt: nowIso() } }] },
      { $set: { holder, run_id: runId, expires_at, note: "" } }
    );
    const after = await sb.entities.ProjectLock.get(lock.id);
    if (after.holder === holder) return { ok: true, id: lock.id, expires_at };
  }

  const created = await sb.entities.ProjectLock.create({ project_id: projectId, holder, run_id: runId, expires_at });
  const all = (await sb.entities.ProjectLock.filter({ project_id: projectId }, { sort: "created_date", limit: 10 }))
    .items ?? [];
  const winner = all.find(live);

  if (winner && winner.id !== created.id) {
    await sb.entities.ProjectLock.update(created.id, { holder: "", note: "Lost the race for the project." });
    return { ok: false, holder: winner.holder, runId: winner.run_id };
  }

  return { ok: true, id: created.id, expires_at };
}

export async function renewProjectLock(sb, lockId, holder) {
  if (!lockId) return;
  const lock = await sb.entities.ProjectLock.get(lockId).catch(() => null);
  if (!lock || lock.holder !== holder) return;
  await sb.entities.ProjectLock.update(lockId, {
    expires_at: new Date(Date.now() + TTL_MS).toISOString(),
  });
}

export async function releaseProjectLock(sb, lockId, note = "") {
  if (!lockId) return;
  await sb.entities.ProjectLock
    .update(lockId, { holder: "", expires_at: new Date(0).toISOString(), note })
    .catch(() => null);
}

/** True when another run currently holds the project. */
export async function projectIsLocked(sb, projectId, exceptRunId) {
  const items = (await sb.entities.ProjectLock.filter({ project_id: projectId }, { limit: 10 })).items ?? [];
  return items.some((lock) => live(lock) && lock.run_id !== exceptRunId);
}