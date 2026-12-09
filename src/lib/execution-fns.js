import { createServerFn } from "@tanstack/react-start";
import { waitUntil } from "base44:runtime";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { modelConfig } from "@/lib/ai-provider.server";
import { computerBrowserOpen, computerConfig, computerListFiles } from "@/lib/computer-client.server";
import { emitEvent } from "@/lib/execution/events.server";
import { cancel, enqueue, reopen, sweepStale } from "@/lib/execution/queue.server";
import { drain } from "@/lib/execution/worker.server";

/**
 * Execution API.
 *
 * Queuing returns immediately: the run is stored first, then the worker is
 * handed the work with `waitUntil`, so the answer never waits for the model and
 * a closed tab cannot lose the task. Everything the UI needs afterwards comes
 * from the run and its events.
 */

const HistoryItem = z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) });

export const enqueueTask = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      prompt: z.string().min(1).max(4000),
      history: z.array(HistoryItem).max(20).optional(),
      threadId: z.string().optional(),
      projectId: z.string().optional(),
      attachmentNames: z.array(z.string().max(160)).max(10).optional(),
      priority: z.number().min(0).max(9).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const client = context.getBase44();
    // Reading the project as the caller is what proves they own it.
    if (data.projectId) await client.entities.Project.get(data.projectId);

    // Every request goes through the brain: it analyses the intent, plans the
    // tasks and supervises them on this same queue.
    const run = await enqueue(client, {
      ownerId: context.user.id,
      projectId: data.projectId,
      threadId: data.threadId,
      goal: data.prompt,
      kind: "brain",
      priority: data.priority ?? 5,
      payload: {
        prompt: data.prompt,
        history: data.history ?? [],
        attachmentNames: data.attachmentNames ?? [],
      },
    });

    await emitEvent(client, run, "queued", "Task queued", "The worker starts it right away.");
    waitUntil(drain(client, { ownerId: context.user.id, max: 3 }).catch(() => null));

    return { runId: run.id, status: run.status };
  });

export const computerCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ command: z.string().min(1).max(500), projectId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const client = context.getBase44();
    if (!computerConfig().connected) {
      return { runId: null, connected: false, reason: "No virtual computer is connected to this workspace." };
    }
    if (data.projectId) await client.entities.Project.get(data.projectId);

    const run = await enqueue(client, {
      ownerId: context.user.id,
      projectId: data.projectId,
      goal: data.command,
      kind: "computer",
      priority: 3,
      payload: { command: data.command },
    });

    await emitEvent(client, run, "queued", "Command queued", data.command);
    waitUntil(drain(client, { ownerId: context.user.id, max: 3 }).catch(() => null));

    return { runId: run.id, connected: true };
  });

/** The plan behind a brain run: its intent, objective and task graph. */
export const planForRun = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ runId: z.string() }))
  .handler(async ({ data, context }) => {
    const client = context.getBase44();
    const run = await client.entities.TaskRun.get(data.runId);
    const page = await client.entities.PlanTask.filter({ brain_run_id: data.runId }, { sort: "order", limit: 60 });
    return {
      tasks: page.items ?? [],
      intent: run.payload?.intent ?? null,
      objective: run.payload?.objective ?? "",
      success: run.payload?.success ?? [],
    };
  });

export const runEvents = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ runId: z.string() }))
  .handler(async ({ data, context }) => {
    const page = await context
      .getBase44()
      .entities.TaskEvent.filter({ run_id: data.runId }, { sort: "seq", limit: 200 });
    return page.items ?? [];
  });

export const cancelRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ runId: z.string() }))
  .handler(async ({ data, context }) => cancel(context.getBase44(), data.runId));

export const retryRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ runId: z.string() }))
  .handler(async ({ data, context }) => {
    const client = context.getBase44();
    const run = await reopen(client, data.runId);
    waitUntil(drain(client, { ownerId: context.user.id, max: 3 }).catch(() => null));
    return { runId: run.id, status: run.status };
  });

/** Recovery sweep for the signed-in owner, also reachable from a scheduler. */
export const recoverRuns = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const client = context.getBase44();
    const recovered = await sweepStale(client, { ownerId: context.user.id });
    waitUntil(drain(client, { ownerId: context.user.id, max: 3 }).catch(() => null));
    return { recovered };
  });

export const executionStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const client = context.getBase44();
    const { rows } = await client.entities.TaskRun.aggregate({ groupBy: "status" });
    const counts = Object.fromEntries((rows ?? []).map((row) => [row.status, row.count]));
    const computer = computerConfig();
    const config = modelConfig();
    return {
      counts,
      computer: { connected: computer.connected, hasDisplay: Boolean(computer.wsUrl) },
      model: { provider: config.providerLabel, model: config.model },
    };
  });

export const computerFiles = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ path: z.string().max(200).optional() }))
  .handler(async ({ data }) => {
    if (!computerConfig().connected) return { connected: false, entries: [] };
    const result = await computerListFiles(data.path ?? ".");
    return { connected: true, entries: result.entries ?? [] };
  });

export const computerOpen = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ url: z.string().max(2000) }))
  .handler(async ({ data }) => {
    if (!computerConfig().connected) return { connected: false };
    await computerBrowserOpen(data.url);
    return { connected: true };
  });