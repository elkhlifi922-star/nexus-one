/**
 * Live run events.
 *
 * Every stage of a run appends one row. The client subscribes to this entity,
 * so the owner sees each step the moment it happens instead of waiting for the
 * whole task. `seq` keeps the order stable even when two rows share a second.
 */

export async function emitEvent(client, run, type, message, detail = "", data = null) {
  if (!run?.id) return null;
  return client.entities.TaskEvent
    .create({
      run_id: run.id,
      owner_id: run.owner_id,
      seq: Date.now(),
      type,
      message: String(message ?? "").slice(0, 200),
      detail: String(detail ?? "").slice(0, 900),
      data: data ?? undefined,
    })
    .catch(() => null);
}

export async function listEvents(client, runId, limit = 200) {
  const page = await client.entities.TaskEvent.filter({ run_id: runId }, { sort: "seq", limit });
  return page.items ?? [];
}