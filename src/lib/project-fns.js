import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { restoreSnapshot } from "@/lib/assistant-tools.server";
import { loadSnapshot, takeSnapshot } from "@/lib/checkpoints.server";
import { acquireProjectLock, releaseProjectLock } from "@/lib/execution/locks.server";

const STALE_RUN_MS = 120000;

/**
 * Task state for a conversation: the latest run with its steps, status and the
 * files it wrote. A run left `running` by a closed tab is reported as
 * interrupted, so the owner can resume it instead of seeing a spinner forever.
 */
export const listRuns = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ threadId: z.string().optional(), projectId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const query = data.threadId
      ? { thread_id: data.threadId }
      : { project_id: data.projectId, status: "running" };
    const page = await base44.entities.TaskRun.filter(query, { sort: "-created_date", limit: 10 });
    const runs = page.items ?? [];

    for (const run of runs) {
      if (run.status !== "running") continue;
      if (Date.now() - new Date(run.updated_date).getTime() < STALE_RUN_MS) continue;
      await base44.entities.TaskRun.update(run.id, { status: "interrupted" });
      run.status = "interrupted";
    }

    return runs[0] ?? null;
  });

export const finishRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ runId: z.string(), status: z.enum(["stopped", "interrupted"]) }))
  .handler(async ({ data, context }) =>
    context.getBase44().entities.TaskRun.update(data.runId, {
      status: data.status,
      finished_at: new Date().toISOString(),
    })
  );

export const listCheckpoints = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ projectId: z.string() }))
  .handler(async ({ data, context }) => {
    const page = await context
      .getBase44()
      .entities.ProjectCheckpoint.filter({ project_id: data.projectId }, { sort: "-created_date", limit: 20 });
    return (page.items ?? []).map((item) => ({
      id: item.id,
      label: item.label,
      source: item.source,
      file_count: item.file_count ?? item.files?.length ?? 0,
      created_date: item.created_date,
    }));
  });

/**
 * Restores a snapshot. The current state is snapshotted first, so a restore is
 * itself reversible.
 */
export const restoreCheckpoint = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ checkpointId: z.string() }))
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const checkpoint = await base44.entities.ProjectCheckpoint.get(data.checkpointId);
    const projectId = checkpoint.project_id;

    // A restore is a write like any other: it waits for the project lock instead of racing a run.
    const lock = await acquireProjectLock(base44, projectId, {
      holder: `restore.${context.user.id}.${Date.now()}`,
      runId: data.checkpointId,
    });
    if (!lock.ok) {
      throw Object.assign(new Error("A task is changing this project right now. Try the restore again in a moment."), {
        status: 409,
      });
    }

    try {
      const page = await base44.entities.ProjectFile.filter({ project_id: projectId }, { limit: 100 });
      const current = page.items ?? [];
      if (current.length) {
        await takeSnapshot(base44, projectId, {
          label: `Before restoring: ${checkpoint.label}`,
          reason: "Snapshot taken automatically before a restore.",
          source: "restore",
          ownerId: context.user.id,
          files: current,
        });
      }

      const snapshot = await loadSnapshot(base44, checkpoint);
      const result = await restoreSnapshot(base44, projectId, snapshot);
      await base44.entities.ProjectActivity.create({
        project_id: projectId,
        owner_id: context.user.id,
        kind: "saved",
        message: `Restored checkpoint: ${checkpoint.label}`,
        detail: `${result.restored} file${result.restored === 1 ? "" : "s"} restored, ${result.removed} removed`,
      });

      return result;
    } finally {
      await releaseProjectLock(base44, lock.id, "Restore finished.");
    }
  });