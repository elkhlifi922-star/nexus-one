import { modelConfig, runStructured } from "@/lib/ai-provider.server";
import { applyEdits, restoreSnapshot, validateEdits } from "@/lib/assistant-tools.server";
import { loadSnapshot, takeSnapshot } from "@/lib/checkpoints.server";
import { computerExec } from "@/lib/computer-client.server";
import { buildAssistantPrompt, normalizeSteps, TURN_SCHEMA } from "./prompt.server";
import { emitEvent } from "./events.server";
import { acquireProjectLock, releaseProjectLock } from "./locks.server";
import { claimNext, heartbeat, requeue, sweepStale } from "./queue.server";
import { verifyProject } from "./verify.server";
import { checkPlanTask, completePlanTask, failPlanTask, runBrain } from "@/lib/brain/controller.server";

/**
 * The execution worker.
 *
 * It is not tied to the request that queued a task: the queue row is claimed
 * first, the work then runs on its own, and the lease it holds is what proves
 * the worker is still alive. Every stage writes an event, so the owner watches
 * the task advance instead of waiting for the end. A run only reaches
 * `completed` after its result was read back and verified.
 */

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const NON_RETRYABLE = [
  "VERIFICATION_FAILED",
  "COMPUTER_NOT_CONNECTED",
  "FORBIDDEN",
  "BAD_COMMAND",
  "COMMAND_FAILED",
  "TASK_CRITERIA_FAILED",
];

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/** Claims and executes up to `max` ready runs, then returns what happened. */
export async function drain(client, { ownerId, max = 2 } = {}) {
  const results = [];
  await sweepStale(client, { ownerId }).catch(() => []);
  for (let index = 0; index < max; index += 1) {
    const claimed = await claimNext(client, { ownerId });
    if (!claimed) break;
    const outcome = await executeRun(client, claimed.run, claimed.token);
    results.push({ runId: claimed.run.id, ...outcome });
  }
  return results;
}

export async function executeRun(client, run, token) {
  const emit = (type, message, detail, data) => emitEvent(client, run, type, message, detail, data);
  const current = () => client.entities.TaskRun.get(run.id).catch(() => null);
  let lockId = null;

  try {
    await emit("claimed", "Worker picked up the task", `Attempt ${run.attempts ?? 1} of ${run.max_attempts ?? 3}`);
    await heartbeat(client, run.id);

    // The brain plans and supervises; it reads the project but never locks or edits it.
    if (run.kind === "brain") return await runBrain(client, run, { emit });

    let project = null;
    let files = [];

    if (run.project_id) {
      project = await client.entities.Project.get(run.project_id).catch(() => null);
      if (!project) throw fail("FORBIDDEN", "The project of this task is not reachable any more.");
      if (run.owner_id && project.created_by_id && project.created_by_id !== run.owner_id) {
        throw fail("FORBIDDEN", "This task does not own the project it points at.");
      }

      const lock = await acquireProjectLock(client, run.project_id, { holder: token, runId: run.id });
      if (!lock.ok) {
        await emit("waiting", "The project is busy with another task", "This task starts as soon as the other one releases it.");
        await requeue(client, run, { delayMs: 4000, countWait: true });
        return { status: "waiting" };
      }
      lockId = lock.id;
      await client.entities.TaskRun.update(run.id, { lock_id: lockId, status: "running" });
      await emit("lock", "Project locked for this task", "No other task can change these files while this one runs.");
      files = (await client.entities.ProjectFile.filter({ project_id: run.project_id }, { limit: 100 })).items ?? [];
    } else {
      await client.entities.TaskRun.update(run.id, { status: "running" });
    }

    if (run.kind === "computer") {
      const outcome = await runComputer(client, run, { emit });
      await releaseProjectLock(client, lockId, "Task finished.");
      return outcome;
    }

    // Recovery: a retried run rolls back to its last good checkpoint first.
    if ((run.attempts ?? 1) > 1 && run.checkpoint_id && run.project_id) {
      const checkpoint = await client.entities.ProjectCheckpoint.get(run.checkpoint_id).catch(() => null);
      if (checkpoint) {
        const snapshot = await loadSnapshot(client, checkpoint);
        const restored = await restoreSnapshot(client, run.project_id, snapshot);
        await emit("resumed", "Rolled back to the last good checkpoint", `${restored.restored} file(s) restored before retrying.`);
        files = (await client.entities.ProjectFile.filter({ project_id: run.project_id }, { limit: 100 })).items ?? [];
      }
    }

    if ((await current())?.status === "cancelled") return { status: "cancelled" };

    let checkpoint = null;
    if (project && files.length) {
      checkpoint = await takeSnapshot(client, project.id, {
        label: `Before: ${String(run.goal).slice(0, 70)}`,
        reason: "Snapshot taken before the worker changed files.",
        source: "assistant",
        runId: run.id,
        ownerId: run.owner_id,
        files,
      });
      await client.entities.TaskRun.update(run.id, { checkpoint_id: checkpoint.id });
      await emit("checkpoint", "Checkpoint saved", `${checkpoint.file_count ?? files.length} file(s) captured.`, {
        checkpointId: checkpoint.id,
      });
    }
    await heartbeat(client, run.id);

    const config = modelConfig();
    const { parsed } = await runStructured(client, {
      prompt: buildAssistantPrompt({ run, project, files }),
      schema: TURN_SCHEMA,
    });

    const reply = String(parsed?.reply ?? "").trim();
    const steps = normalizeSteps(parsed?.steps, "done");
    await client.entities.TaskRun.update(run.id, { steps, provider: config.providerLabel, model: config.model });
    await emit("plan", "Plan ready", steps.map((step) => step.title).join(" · "), { steps });
    await heartbeat(client, run.id);

    if ((await current())?.status === "cancelled") return { status: "cancelled" };

    const { accepted, rejected } = validateEdits(parsed?.edits, { hasProject: Boolean(project) });
    let applied = [];
    if (project && accepted.length) {
      applied = await applyEdits(client, project.id, accepted);
      for (const item of applied) await emit("edit", `Wrote ${item.path}`, item.action, item);
    }
    if (rejected.length) {
      await emit(
        "verify",
        "Some edits were refused",
        rejected.map((item) => `${item.path || "unnamed"}: ${item.reason}`).join(" · ")
      );
    }

    await client.entities.TaskRun.update(run.id, { status: "verifying", applied_files: applied });
    await emit("verify", "Checking the result", "Reading the files back and validating the page.");
    const after = project
      ? (await client.entities.ProjectFile.filter({ project_id: project.id }, { limit: 100 })).items ?? []
      : [];
    // A task without a project is a conversation: it has no files to verify.
    const verification = project
      ? verifyProject(after)
      : { ok: true, checked_at: iso(), checks: [], error_count: 0, warning_count: 0, summary: "No project attached, so no files to verify." };
    await emit(
      "verify",
      verification.summary,
      verification.checks.map((check) => `${check.severity}: ${check.message}`).join(" · "),
      verification
    );
    if (!verification.ok) throw fail("VERIFICATION_FAILED", verification.summary);

    // A plan task also has to meet its own acceptance checks before it counts.
    let criteria = null;
    if (run.payload?.brainTaskId) {
      criteria = await checkPlanTask(client, run, after);
      if (criteria && !criteria.result.ok) throw fail("TASK_CRITERIA_FAILED", criteria.result.summary);
      await emit("verify", "Task acceptance checks", criteria?.result?.summary ?? "No criteria were set.");
    }

    await client.entities.TaskRun.update(run.id, {
      status: "completed",
      reply,
      applied_files: applied,
      verification,
      provider: config.providerLabel,
      model: config.model,
      summary: reply.slice(0, 300) || verification.summary,
      finished_at: iso(),
      lease_owner: "",
      error_code: "",
    });
    await emit("completed", "Task complete", verification.summary, { applied });
    await releaseProjectLock(client, lockId, "Task finished.");

    // The brain learns the task is done, then supervises the rest of the plan.
    if (criteria) await completePlanTask(client, run, { reply, applied, criteria: criteria.result }).catch(() => null);

    if (run.thread_id) {
      await recordMessage(client, run, { reply, steps, applied, checkpointId: checkpoint?.id ?? run.checkpoint_id });
    }
    if (project) {
      await client.entities.ProjectActivity.create({
        project_id: project.id,
        owner_id: run.owner_id,
        kind: "saved",
        message: applied.length
          ? `Assistant updated ${applied.length} file${applied.length === 1 ? "" : "s"}`
          : "Assistant answered without changing files",
        detail: applied.map((item) => `${item.path} (${item.action})`).join(", ") || verification.summary,
      });
      if (applied.length) await client.entities.Project.update(project.id, { status: "in_progress" });
    }

    return { status: "completed" };
  } catch (error) {
    const code = error?.code || "WORKER_ERROR";
    const message = String(error?.message ?? "The worker failed.");
    const attempts = run.attempts ?? 1;
    const canRetry = !NON_RETRYABLE.includes(code) && attempts < (run.max_attempts ?? 3);

    await releaseProjectLock(client, lockId, `Run failed: ${message}`.slice(0, 180));
    await emit(canRetry ? "retry" : "failed", canRetry ? "Attempt failed, retrying" : "Task failed", message, { code });

    if (canRetry) {
      await requeue(client, run, { nextAttempt: true, delayMs: 4000 * attempts, reason: message });
      return { status: "retrying", code };
    }

    if (run.payload?.brainTaskId) await failPlanTask(client, run, `${code}: ${message}`).catch(() => null);

    await client.entities.TaskRun.update(run.id, {
      status: "failed",
      error_code: code,
      summary: message.slice(0, 300),
      finished_at: iso(),
      lease_owner: "",
    });
    if (run.project_id) {
      await client.entities.ProjectActivity
        .create({ project_id: run.project_id, owner_id: run.owner_id, kind: "error", message: "Task failed", detail: message.slice(0, 300) })
        .catch(() => null);
    }
    return { status: "failed", code };
  }
}

/** A command run inside the virtual computer. It is only complete when it exited cleanly. */
async function runComputer(client, run, { emit }) {
  const command = String(run.payload?.command ?? "").trim();
  await emit("command", "Running a command in the virtual computer", command);
  const result = await computerExec(command);
  const output = String(result.output ?? "").slice(0, 4000);
  await emit("output", `Command exited with code ${result.exitCode}`, output, { exitCode: result.exitCode });

  if (result.exitCode !== 0) throw fail("COMMAND_FAILED", `The command exited with code ${result.exitCode}.`);

  await client.entities.TaskRun.update(run.id, {
    status: "completed",
    reply: output,
    summary: "Command exited with code 0",
    verification: { ok: true, checked_at: iso(), summary: "Command exited with code 0", checks: [] },
    finished_at: iso(),
    lease_owner: "",
  });
  await emit("completed", "Task complete", "The command finished inside the virtual computer.");
  return { status: "completed" };
}

async function recordMessage(client, run, { reply, steps, applied, checkpointId }) {
  await client.entities.Message
    .create({
      thread_id: run.thread_id,
      owner_id: run.owner_id,
      role: "assistant",
      content: reply || "The task finished without a written answer.",
      steps: steps.map((step) => ({ title: step.title, detail: step.detail })),
      applied_files: applied,
      run_id: run.id,
      checkpoint_id: checkpointId,
      model: run.model,
    })
    .catch(() => null);

  const thread = await client.entities.Thread.get(run.thread_id).catch(() => null);
  await client.entities.Thread
    .update(run.thread_id, {
      last_message: (reply || "Task finished").slice(0, 140),
      message_count: (thread?.message_count ?? 0) + 1,
    })
    .catch(() => null);
}