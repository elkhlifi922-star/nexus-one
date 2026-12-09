import { enqueue, requeue } from "@/lib/execution/queue.server";
import { verifyProject } from "@/lib/execution/verify.server";
import { analyzeIntent } from "./intent.server";
import { buildPlan } from "./planner.server";
import { proposeRecovery } from "./recovery.server";
import { checkTask } from "./quality.server";
import { memoryBrief, taskPrompt } from "./prompts.server";
import { appendCompleted, appendIssue, loadMemory, rememberPlan, setPosition } from "./memory.server";
import { loadConversationContext } from "./context.server";
import { computerConfig, computerStatus } from "@/lib/computer-client.server";

/**
 * The central brain: execution controller.
 *
 * One run of kind `brain` owns a request. It analyses the intent, decomposes the
 * goal into a graph of tasks, hands each ready task to the existing queue as its
 * own run, and keeps supervising until every task is done, failed or blocked.
 * It never edits files itself and never fakes progress: everything it reports
 * comes from a stored row or a stored event.
 */

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const MAX_ROUNDS = 40;
const MAX_REPLANS = 3;
const SUPERVISE_DELAY = 2500;
const OPEN = ["pending", "running"];
const SATISFIED = ["done", "skipped"];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isArabic = (text) => /[\u0600-\u06FF]/.test(String(text ?? ""));

export async function runBrain(client, run, { emit }) {
  const memory = await loadMemory(client, {
    projectId: run.project_id,
    threadId: run.thread_id,
    ownerId: run.owner_id,
  });
  const tasks = await listTasks(client, run.id);
  if (!tasks.length) return planPhase(client, run, { emit, memory });
  return supervise(client, run, { emit, memory, tasks });
}

/* ------------------------------- planning ------------------------------- */

async function planPhase(client, run, { emit, memory }) {
  const project = run.project_id
    ? await client.entities.Project.get(run.project_id).catch(() => null)
    : null;
  const files = project ? await listFiles(client, project.id) : [];
  const prompt = String(run.payload?.prompt ?? run.goal ?? "");

  // What this message is attached to: the real conversation, the earlier plan and
  // its unfinished tasks, the files sent with it, and the reference words used.
  const context = await loadConversationContext(client, {
    threadId: run.thread_id,
    runId: run.id,
    history: run.payload?.history ?? [],
    prompt,
    attachments: run.payload?.attachmentNames ?? [],
  });

  const intent = await analyzeIntent(client, { prompt, project, files, memory, context });

  await emit(
    "intent",
    `Request understood: ${intent.act} · ${intent.type}`,
    [intent.goal, intent.reference ? `refers to: ${intent.reference}` : "", intent.deliverable].filter(Boolean).join(" · ").slice(0, 500),
    {
      type: intent.type,
      act: intent.act,
      reference: intent.reference,
      reference_kind: intent.reference_kind,
      tone: intent.tone,
      goal: intent.goal,
      ready: intent.ready,
      complexity: intent.complexity,
      act_source: intent.act_source,
      act_conflict: intent.act_conflict,
      model_act: intent.act_model,
      context: { turns: context.history.length, openTasks: context.openTasks.length },
    }
  );
  await client.entities.TaskRun
    .update(run.id, { payload: { ...(run.payload ?? {}), intent, planned: false } })
    .catch(() => null);

  // The owner asked to carry on: the earlier plan is resumed, not replaced and
  // not questioned again. Whatever is already decided stays decided.
  if (intent.act === "continue" && context.openTasks.length && context.prior?.runId) {
    await client.entities.TaskRun
      .update(context.prior.runId, {
        status: "queued",
        available_at: iso(),
        lease_owner: "",
        lease_expires_at: null,
        finished_at: null,
        error_code: "",
        summary: "Resumed by the owner.",
      })
      .catch(() => null);
    await emit(
      "resumed",
      `Continuing ${context.openTasks.length} unfinished task${context.openTasks.length === 1 ? "" : "s"}`,
      context.openTasks.map((task) => `${task.key} ${task.title}`).join(" · ").slice(0, 400)
    );
    return finish(client, run, {
      status: "completed",
      reply: isArabic(prompt)
        ? `نكمل من حيث توقفنا: ${context.prior.goal}. المتبقي: ${context.openTasks.map((task) => task.title).join("، ")}.`
        : `Continuing where we stopped: ${context.prior.goal}. Left to do: ${context.openTasks.map((task) => task.title).join(", ")}.`,
      summary: "Resumed the unfinished plan.",
      emit,
    });
  }

  // "كمل" with nothing left to resume never starts a new plan.
  if (intent.act === "continue") {
    return finish(client, run, {
      status: "completed",
      reply: isArabic(prompt)
        ? "ما كاين حتى شي حاجة مازال ما كملاتش باش نكملها."
        : "There is nothing unfinished to continue.",
      summary: "Nothing to resume.",
      emit,
    });
  }

  // The owner stopped: no new task is created and nothing is edited.
  if (intent.act === "cancel") {
    return finish(client, run, {
      status: "completed",
      reply: isArabic(prompt) ? "وقفت. لن أبدأ أي مهمة جديدة." : "Stopped. I will not start any new task.",
      summary: "Stopped at the owner's request.",
      emit,
    });
  }

  // The owner refused the result: the brain asks what should change instead of
  // guessing, and no task is created until that is clear.
  if (intent.act === "reject") {
    return finish(client, run, {
      status: "completed",
      errorCode: "NEEDS_INPUT",
      reply: isArabic(prompt)
        ? "فهمت أن النتيجة ما عجباتكش، وما بدّلت حتى شي حاجة. شنو بالضبط اللي تريد نبدّل: التصميم، النصوص، الألوان، ولا حاجة أخرى؟"
        : "Understood: the result is not what you want, and nothing was changed. What exactly should change: the layout, the wording, the colors, or something else?",
      summary: "Rejected by the owner; waiting for what should change.",
      emit,
    });
  }

  if (intent.type === "question") {
    return finish(client, run, {
      status: "completed",
      reply: intent.answer || intent.goal,
      summary: "Answered without changing files.",
      emit,
    });
  }

  if (!intent.ready) {
    const questions = intent.questions.length ? intent.questions : intent.missing;
    const arabic = isArabic(prompt);
    return finish(client, run, {
      status: "completed",
      reply: [
        arabic ? "قبل أن أبدأ أحتاج إلى:" : "Before I start, I need:",
        ...questions.map((question) => `• ${question}`),
      ].join("\n"),
      summary: arabic ? "بانتظار إجابة المالك." : "Waiting for the owner to answer.",
      errorCode: "NEEDS_INPUT",
      emit,
    });
  }

  // What this workspace can really do is checked before a plan exists.
  const capabilities = await readCapabilities();
  const plan = await buildPlan(client, { prompt, intent, memory, project, files, capabilities });

  const guarded = enforceCapabilities(plan, { capabilities, intent, project, arabic: isArabic(prompt) });
  if (!guarded.ok) {
    return finish(client, run, {
      status: "failed",
      errorCode: "CAPABILITY_MISSING",
      reply: guarded.reason,
      summary: "Needs the virtual computer, which is not connected.",
      emit,
    });
  }
  if (guarded.converted.length) {
    await emit(
      "task",
      "Virtual computer offline: the project files are written by the assistant instead",
      guarded.converted.join(", ")
    );
  }

  if (!plan.tasks.length) {
    return finish(client, run, {
      status: "failed",
      errorCode: "EMPTY_PLAN",
      reply: isArabic(prompt)
        ? "لم أستطع تحويل الطلب إلى خطوات قابلة للتنفيذ."
        : "I could not turn this request into steps that can run.",
      summary: "The plan came back empty.",
      emit,
    });
  }

  await rememberPlan(client, { projectId: run.project_id, threadId: run.thread_id, ownerId: run.owner_id }, {
    requirements: intent.requirements,
    objective: plan.objective || intent.goal,
    deliverable: intent.deliverable,
  });

  // What the workers receive: the same requirements and decisions, so a long
  // plan never loses what the owner asked for at the start.
  const brief = memoryBrief({
    ...memory,
    requirements: [...new Set([...(memory.requirements ?? []), ...(intent.requirements ?? [])])],
    decisions: [...(memory.decisions ?? []), { text: plan.objective || intent.goal }],
  }).slice(0, 1800);

  await emit(
    "plan",
    `Plan ready: ${plan.tasks.length} task${plan.tasks.length === 1 ? "" : "s"}`,
    plan.tasks.map((task) => `${task.key} · ${task.title}`).join(" · ").slice(0, 900),
    {
      objective: plan.objective,
      success: plan.success,
      tasks: plan.tasks.map((task) => ({
        key: task.key,
        title: task.title,
        depends_on: task.depends_on,
        kind: task.kind,
      })),
    }
  );

  const created = await createTasks(client, run, plan.tasks);

  await client.entities.TaskRun.update(run.id, {
    steps: stepsFrom(created),
    // Child tasks always outrank the supervisor, so they are claimed first.
    priority: 9,
    payload: {
      ...(run.payload ?? {}),
      intent,
      capabilities,
      needs_computer: plan.needs_computer === true,
      objective: plan.objective,
      success: plan.success,
      planned: true,
      memoryBrief: brief,
      rounds: 1,
      replans: 0,
      recoveredKeys: [],
    },
  });

  const scheduled = await scheduleReady(client, run, created, emit);
  if (!scheduled) {
    await markBlocked(client, created.filter((task) => task.status === "pending"));
    return finish(client, run, {
      status: "failed",
      errorCode: "PLAN_STUCK",
      reply: isArabic(prompt)
        ? "الخطة لا تحتوي على مهمة يمكن أن تبدأ."
        : "The plan has no task that can start.",
      summary: "No task in the plan could start.",
      emit,
    });
  }

  await requeue(client, run, { delayMs: SUPERVISE_DELAY });
  return { status: "supervising" };
}

/* ------------------------------ supervising ----------------------------- */

async function supervise(client, run, { emit, memory, tasks }) {
  const rounds = (run.payload?.rounds ?? 0) + 1;

  if (rounds > MAX_ROUNDS) {
    await markBlocked(client, tasks.filter((task) => task.status === "pending"));
    return finish(client, run, {
      status: "failed",
      errorCode: "PLAN_TIMEOUT",
      reply: isArabic(run.payload?.prompt) ? "توقفت الخطة بعد وقت طويل دون اكتمال." : "This plan took too long and was stopped.",
      summary: "The plan ran out of supervision rounds.",
      emit,
    });
  }

  const failed = tasks.filter((task) => task.status === "failed");
  if (failed.length) return recover(client, run, { emit, memory, tasks, failed });

  const open = tasks.filter((task) => OPEN.includes(task.status));
  const blocked = tasks.filter((task) => task.status === "blocked");

  if (!open.length) {
    if (blocked.length) {
      return finish(client, run, {
        status: "failed",
        errorCode: "PLAN_BLOCKED",
        reply: isArabic(run.payload?.prompt)
          ? `تعذّر إكمال ${blocked.length} مهمة لأن الخطوة التي تعتمد عليها لم تنجح.`
          : `${blocked.length} task${blocked.length === 1 ? "" : "s"} could not run because a step they depend on failed.`,
        summary: `${blocked.length} task(s) blocked.`,
        emit,
      });
    }
    return complete(client, run, { emit, tasks });
  }

  const scheduled = await scheduleReady(client, run, tasks, emit);
  const running = tasks.filter((task) => task.status === "running");

  if (!scheduled && !running.length) {
    await markBlocked(client, tasks.filter((task) => task.status === "pending"));
    return finish(client, run, {
      status: "failed",
      errorCode: "PLAN_STUCK",
      reply: isArabic(run.payload?.prompt)
        ? "توقفت الخطة: خطوة لا يمكن أن تنفّذ تعطّل الباقي."
        : "The plan stalled: a step that can never run is blocking the rest.",
      summary: "No runnable task left.",
      emit,
    });
  }

  await client.entities.TaskRun.update(run.id, {
    steps: stepsFrom(tasks),
    payload: { ...(run.payload ?? {}), rounds },
  });
  await requeue(client, run, { delayMs: SUPERVISE_DELAY });
  return { status: "supervising" };
}

async function complete(client, run, { emit, tasks }) {
  const project = run.project_id
    ? await client.entities.Project.get(run.project_id).catch(() => null)
    : null;
  const files = project ? await listFiles(client, project.id) : [];
  const verification = verifyProject(files);

  await emit(
    "verify",
    verification.summary,
    verification.checks.map((check) => `${check.severity}: ${check.message}`).join(" · ").slice(0, 900),
    verification
  );

  const applied = dedupeApplied(tasks.flatMap((task) => task.applied ?? []));
  const reply = completionReply(run, tasks);

  await client.entities.TaskRun.update(run.id, {
    verification,
    applied_files: applied,
    steps: stepsFrom(tasks),
  });
  await setPosition(client, { projectId: run.project_id, threadId: run.thread_id, ownerId: run.owner_id }, "plan completed");

  return finish(client, run, { status: "completed", reply, summary: verification.summary, emit });
}

function completionReply(run, tasks) {
  const arabic = isArabic(run.payload?.prompt ?? run.goal);
  const done = tasks.filter((task) => SATISFIED.includes(task.status));
  const files = [...new Set(tasks.flatMap((task) => (task.applied ?? []).map((file) => file.path)))];

  if (arabic) {
    return [
      `نفّذت الخطة: ${done.length} من ${tasks.length} مهمة.`,
      files.length ? `الملفات التي تغيّرت: ${files.join("، ")}.` : "",
      `الخطوات: ${done.map((task) => `${task.key} ${task.title}`).join(" · ")}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    `Plan executed: ${done.length} of ${tasks.length} tasks done.`,
    files.length ? `Files changed: ${files.join(", ")}.` : "",
    `Steps: ${done.map((task) => `${task.key} ${task.title}`).join(" · ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/* ------------------------------- recovery ------------------------------- */

async function recover(client, run, { emit, memory, tasks, failed }) {
  const replans = run.payload?.replans ?? 0;
  const handled = new Set(run.payload?.recoveredKeys ?? []);
  const fresh = failed.filter((task) => !handled.has(task.key));

  if (!fresh.length || replans >= MAX_REPLANS) {
    await markBlocked(client, tasks.filter((task) => task.status === "pending"));
    return finish(client, run, {
      status: "failed",
      errorCode: "PLAN_FAILED",
      reply: isArabic(run.payload?.prompt)
        ? "توقفت الخطة عند مهمة فشلت ولم أجد طريقاً بديلاً آمناً."
        : "The plan stopped at a failed task and no safe alternative was found.",
      summary: `${failed.length} task(s) failed: ${failed.map((task) => `${task.key} ${task.error ?? ""}`).join(" · ")}`.slice(0, 300),
      emit,
    });
  }

  const task = fresh[0];
  const decision = await proposeRecovery(client, { task, tasks, memory, intent: run.payload?.intent });

  await emit(
    "replan",
    `Re-planning after ${task.key} failed`,
    `${decision.strategy}: ${decision.reason}`.slice(0, 900),
    { taskKey: task.key, strategy: decision.strategy }
  );
  await appendIssue(
    client,
    { projectId: run.project_id, threadId: run.thread_id, ownerId: run.owner_id },
    `${task.key} ${task.title} failed: ${task.error ?? "unknown"}`
  );

  if (decision.strategy === "abort") {
    await markBlocked(client, tasks.filter((item) => item.status === "pending"));
    return finish(client, run, {
      status: "failed",
      errorCode: "PLAN_ABANDONED",
      reply: isArabic(run.payload?.prompt)
        ? `توقفت عن الخطة: ${decision.reason}`
        : `I stopped the plan: ${decision.reason}`,
      summary: decision.reason || `Abandoned after ${task.key} failed.`,
      emit,
    });
  }

  if (decision.strategy === "skip") {
    await client.entities.PlanTask.update(task.id, { status: "skipped", result: decision.reason }).catch(() => null);
    await emit("task", `Skipped ${task.key}`, decision.reason);
  }

  if (decision.strategy === "replace") {
    const replacements = await createTasks(client, run, decision.tasks.map((item, index) => ({
      ...item,
      key: `${task.key}-R${(replans + 1)}${replacementsSuffix(index)}`,
      depends_on: item.depends_on?.length ? item.depends_on : task.depends_on ?? [],
      order: (tasks.length ?? 0) + index,
    })));
    const newKeys = replacements.map((item) => item.key);

    // Tasks waiting on the failed one now wait on its replacement instead.
    for (const dependent of tasks.filter((item) => (item.depends_on ?? []).includes(task.key))) {
      const dependsOn = [...(dependent.depends_on ?? []).filter((key) => key !== task.key), ...newKeys];
      await client.entities.PlanTask.update(dependent.id, { depends_on: dependsOn }).catch(() => null);
    }
    await client.entities.PlanTask.update(task.id, { status: "skipped", result: `Replaced by ${newKeys.join(", ")}` }).catch(() => null);
    await emit("task", `Replaced ${task.key}`, `New steps: ${replacements.map((item) => `${item.key} ${item.title}`).join(" · ")}`);
  }

  await client.entities.TaskRun.update(run.id, {
    payload: {
      ...(run.payload ?? {}),
      recoveredKeys: [...handled, task.key],
      replans: replans + 1,
    },
  });

  const updated = await listTasks(client, run.id);
  await client.entities.TaskRun.update(run.id, { steps: stepsFrom(updated) });
  await scheduleReady(client, run, updated, emit);
  await requeue(client, run, { delayMs: 2000 });
  return { status: "supervising" };
}

const replacementsSuffix = (index) => (index === 0 ? "" : String.fromCharCode(97 + index));

/* ------------------------------- scheduling ----------------------------- */

async function createTasks(client, run, planTasks) {
  const created = [];
  for (let index = 0; index < planTasks.length; index += 1) {
    const task = planTasks[index];
    const row = await client.entities.PlanTask.create({
      brain_run_id: run.id,
      project_id: run.project_id || "",
      thread_id: run.thread_id || "",
      owner_id: run.owner_id,
      key: task.key,
      title: task.title,
      description: task.description,
      expected: task.expected,
      depends_on: task.depends_on ?? [],
      priority: task.priority ?? index + 1,
      kind: task.kind === "computer" ? "computer" : "assistant",
      command: task.command ?? "",
      validation: task.validation ?? [],
      status: "pending",
      attempts: 0,
      order: task.order ?? index,
    });
    created.push(row);
  }
  return created;
}

async function scheduleReady(client, run, tasks, emit) {
  const satisfied = new Set(tasks.filter((task) => SATISFIED.includes(task.status)).map((task) => task.key));
  const pending = tasks
    .filter((task) => task.status === "pending")
    .sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || (a.order ?? 0) - (b.order ?? 0));

  let count = 0;
  for (const task of pending) {
    if (!(task.depends_on ?? []).every((key) => satisfied.has(key))) continue;

    const child = await enqueue(client, {
      ownerId: run.owner_id,
      projectId: run.project_id,
      goal: `${task.key}: ${task.title}`.slice(0, 200),
      priority: clamp(task.priority ?? 3, 1, 9),
      kind: task.kind === "computer" ? "computer" : "assistant",
      payload:
        task.kind === "computer"
          ? { command: task.command || task.description, brainRunId: run.id, brainTaskId: task.id, taskKey: task.key }
          : {
              prompt: taskPrompt(task),
              history: [],
              context: run.payload?.memoryBrief ?? "",
              brainRunId: run.id,
              brainTaskId: task.id,
              taskKey: task.key,
            },
    });

    await client.entities.PlanTask.update(task.id, {
      status: "running",
      run_id: child.id,
      attempts: (task.attempts ?? 0) + 1,
    });
    await emit("task", `Started ${task.key}`, task.title);
    count += 1;
  }
  return count;
}

async function markBlocked(client, tasks) {
  for (const task of tasks ?? []) {
    await client.entities.PlanTask.update(task.id, { status: "blocked" }).catch(() => null);
  }
}

/* --------------------------- task level results -------------------------- */

/** Read by the worker before a task run can count as complete. */
export async function checkPlanTask(client, run, files) {
  if (!run?.payload?.brainTaskId) return null;
  const task = await client.entities.PlanTask.get(run.payload.brainTaskId).catch(() => null);
  if (!task) return null;
  return { task, result: checkTask(task, files) };
}

/** Called by the worker once a task run finished and its checks passed. */
export async function completePlanTask(client, run, { reply, applied, criteria }) {
  const taskId = run?.payload?.brainTaskId;
  if (!taskId) return null;

  const task = await client.entities.PlanTask.update(taskId, {
    status: "done",
    result: String(reply ?? "").slice(0, 600),
    applied: applied ?? [],
    error: "",
  }).catch(() => null);

  await appendCompleted(
    client,
    { projectId: run.project_id, threadId: run.thread_id, ownerId: run.owner_id },
    { key: run.payload.taskKey ?? "task", title: criteria?.task?.title ?? run.goal }
  );
  await nudge(client, run.payload.brainRunId);
  return task;
}

/** Called by the worker when a task run failed. */
export async function failPlanTask(client, run, message) {
  const taskId = run?.payload?.brainTaskId;
  if (!taskId) return null;
  await client.entities.PlanTask
    .update(taskId, { status: "failed", error: String(message).slice(0, 400) })
    .catch(() => null);
  await appendIssue(
    client,
    { projectId: run.project_id, threadId: run.thread_id, ownerId: run.owner_id },
    `${run.payload?.taskKey ?? "task"} failed: ${String(message).slice(0, 200)}`
  );
  await nudge(client, run.payload?.brainRunId);
  return null;
}

async function nudge(client, brainRunId) {
  if (!brainRunId) return;
  const brain = await client.entities.TaskRun.get(brainRunId).catch(() => null);
  if (!brain || !["queued", "waiting"].includes(brain.status)) return;
  await client.entities.TaskRun.update(brainRunId, { status: "queued", available_at: iso() }).catch(() => null);
}

/* -------------------------------- helpers ------------------------------- */

/* ----------------------------- capabilities ----------------------------- */

/** What this workspace can actually do right now, read before planning. */
async function readCapabilities() {
  if (!computerConfig().connected) {
    return { computer: false, reason: "The virtual computer control plane is not configured." };
  }
  const status = await computerStatus().catch(() => ({ connected: false, reason: "The virtual computer did not answer." }));
  return { computer: Boolean(status.connected), reason: String(status.reason ?? "") };
}

/**
 * A task that needs a tool this workspace does not have is never created as if
 * it could run. When writing the project files reaches the same result, the
 * assistant does that instead; otherwise the plan is refused with the reason,
 * before any task row exists.
 */
function enforceCapabilities(plan, { capabilities, intent, project, arabic }) {
  const computerTasks = (plan.tasks ?? []).filter((task) => task.kind === "computer");
  if (capabilities.computer || (!plan.needs_computer && !computerTasks.length)) {
    return { ok: true, converted: [] };
  }

  if (plan.needs_computer || !project || intent.type === "operate") {
    return {
      ok: false,
      reason: arabic
        ? "هذا الطلب يحتاج الجهاز الافتراضي، وهو غير موصول بهذه المساحة، وما كايناش طريقة بديلة آمنة. ما أنشأت حتى مهمة وما بدّلت حتى ملف. باش يتفعّل: اضبط COMPUTER_CONTROL_URL و COMPUTER_CONTROL_KEY ومن بعد شغّل حاوية الجهاز."
        : "This request needs the virtual computer, which is not connected to this workspace, and there is no safe alternative. No task was created and no file was changed. To enable it: set COMPUTER_CONTROL_URL and COMPUTER_CONTROL_KEY, then start the computer container.",
    };
  }

  for (const task of computerTasks) {
    task.kind = "assistant";
    task.command = "";
    task.description = `${task.description} (نفّذها بكتابة ملفات المشروع مباشرة، لا بأمر داخل الجهاز.)`.slice(0, 1400);
  }
  return { ok: true, converted: computerTasks.map((task) => task.key) };
}

async function listTasks(client, brainRunId) {
  const page = await client.entities.PlanTask
    .filter({ brain_run_id: brainRunId }, { sort: "order", limit: 60 })
    .catch(() => ({ items: [] }));
  return page.items ?? [];
}

async function listFiles(client, projectId) {
  const page = await client.entities.ProjectFile.filter({ project_id: projectId }, { limit: 100 }).catch(() => ({ items: [] }));
  return page.items ?? [];
}

function stepsFrom(tasks, forceState) {
  return (tasks ?? []).map((task) => ({
    title: `${task.key} ${task.title}`.slice(0, 160),
    detail: task.expected || task.description || "",
    state: forceState || (SATISFIED.includes(task.status) ? "done" : ["failed", "blocked"].includes(task.status) ? "failed" : "pending"),
  }));
}

function dedupeApplied(items) {
  const seen = new Map();
  for (const item of items ?? []) {
    if (!item?.path) continue;
    seen.set(item.path, item);
  }
  return [...seen.values()];
}

async function finish(client, run, { status, reply, summary, errorCode, emit }) {
  const text = String(reply ?? "").slice(0, 6000);

  // The answer is stored before the run is marked finished, so the moment the
  // interface sees the run end the reply is already in the conversation.
  if (run.thread_id && text) await writeMessage(client, run, text);

  await client.entities.TaskRun.update(run.id, {
    status,
    reply: text,
    summary: String(summary || text).slice(0, 300),
    error_code: errorCode || "",
    finished_at: iso(),
    lease_owner: "",
  });

  if (emit) {
    await emit(
      status === "completed" ? "completed" : "failed",
      status === "completed" ? "Task complete" : "Task failed",
      String(summary || text).slice(0, 400)
    );
  }
  return { status };
}

async function writeMessage(client, run, content) {
  await client.entities.Message
    .create({
      thread_id: run.thread_id,
      owner_id: run.owner_id,
      role: "assistant",
      content,
      run_id: run.id,
      model: run.model,
    })
    .catch(() => null);

  const thread = await client.entities.Thread.get(run.thread_id).catch(() => null);
  await client.entities.Thread
    .update(run.thread_id, {
      last_message: content.slice(0, 140),
      message_count: (thread?.message_count ?? 0) + 1,
    })
    .catch(() => null);
}