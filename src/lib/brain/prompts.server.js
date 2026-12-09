/**
 * Prompts and JSON schemas for the central brain.
 *
 * The brain never sends the whole conversation: it reads a compact memory brief
 * and the project's files, so a long chat stays cheap and the plan stays focused
 * on the goal.
 */

import { buildContextBlock } from "./context.server";

export const INTENT_SCHEMA = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: ["question", "change", "build", "operate"],
      description: "question: only wants an answer. change: edit the existing project. build: create a new page or app. operate: needs a command inside the virtual computer.",
    },
    goal: { type: "string", description: "The goal in one sentence, in the owner's language." },
    requirements: { type: "array", items: { type: "string" }, description: "Concrete things the result must contain." },
    missing: { type: "array", items: { type: "string" }, description: "Information without which the result would be wrong." },
    constraints: { type: "array", items: { type: "string" }, description: "Limits or resources stated or clearly implied." },
    deliverable: { type: "string", description: "What the owner receives when this is done." },
    ready: { type: "boolean", description: "False only when a missing item changes the deliverable fundamentally." },
    questions: { type: "array", items: { type: "string" }, description: "At most 3 short questions, only when ready is false." },
    answer: { type: "string", description: "When type is question: the complete answer. Otherwise empty." },
    complexity: { type: "string", enum: ["simple", "medium", "large"] },
    act: {
      type: "string",
      enum: ["request", "question", "continue", "correct", "reject", "approve", "hint", "refer", "switch_topic", "cancel"],
      description: "What the owner is doing with this message, read against the conversation. cancel means stop now.",
    },
    reference: { type: "string", description: "The exact earlier item this message points at. Empty when it points at nothing." },
    reference_kind: {
      type: "string",
      enum: ["none", "previous_reply", "previous_task", "attachment", "project", "earlier_message"],
    },
    continues_previous: { type: "boolean", description: "True when the message carries on earlier work." },
    prior_goal: { type: "string", description: "The earlier goal this message continues, corrects or rejects." },
    tone: {
      type: "object",
      description: "An estimate of how the owner sounds, never a fact about them.",
      properties: {
        label: {
          type: "string",
          enum: ["neutral", "calm", "happy", "excited", "frustrated", "angry", "sad", "anxious", "sarcastic", "rushed"],
        },
        confidence: { type: "number", description: "Between 0 and 1." },
        evidence: { type: "string", description: "The words that led to this estimate." },
      },
      required: ["label", "confidence", "evidence"],
    },
  },
  required: [
    "type",
    "goal",
    "requirements",
    "missing",
    "constraints",
    "deliverable",
    "ready",
    "questions",
    "answer",
    "complexity",
    "act",
    "reference",
    "reference_kind",
    "continues_previous",
    "prior_goal",
    "tone",
  ],
};

const VALIDATION_SCHEMA = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["file_exists", "contains", "not_contains", "min_files", "html_title"] },
    path: { type: "string", description: "File path for file_exists, contains and not_contains." },
    value: { type: "string", description: "Expected text, or the minimum number of files." },
  },
  required: ["type"],
};

export const PLAN_TASK_SCHEMA = {
  type: "object",
  properties: {
    key: { type: "string", description: "Short id: T1, T2, T3" },
    title: { type: "string", description: "Imperative one line, in the owner's language." },
    description: { type: "string", description: "What to change, precise enough to run alone." },
    expected: { type: "string", description: "What exists after this task is done." },
    depends_on: { type: "array", items: { type: "string" }, description: "Keys that must finish first." },
    priority: { type: "number", description: "1 runs first." },
    kind: { type: "string", enum: ["assistant", "computer"] },
    command: { type: "string", description: "Shell command, only for kind computer." },
    validation: { type: "array", items: VALIDATION_SCHEMA },
  },
  required: ["key", "title", "description", "expected", "depends_on", "priority", "kind", "validation"],
};

export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    objective: { type: "string" },
    success: { type: "array", items: { type: "string" }, description: "How the owner will judge the result." },
    needs_computer: {
      type: "boolean",
      description: "True only when the request can be done on the virtual computer alone and no file edit reaches it.",
    },
    blocked_reason: {
      type: "string",
      description: "When the request needs a tool that is not available: why it cannot run, in the owner's language. Empty otherwise.",
    },
    tasks: { type: "array", items: PLAN_TASK_SCHEMA },
  },
  required: ["objective", "success", "needs_computer", "blocked_reason", "tasks"],
};

export const RECOVERY_SCHEMA = {
  type: "object",
  properties: {
    strategy: {
      type: "string",
      enum: ["replace", "skip", "abort"],
    },
    reason: { type: "string", description: "Why the previous attempt failed and what changes now." },
    tasks: { type: "array", items: PLAN_TASK_SCHEMA, description: "Replacement tasks, only for strategy replace." },
  },
  required: ["strategy", "reason", "tasks"],
};

const CONTEXT_BUDGET = 9000;

export function fileBrief(files) {
  const parts = [];
  let used = 0;
  for (const file of files ?? []) {
    const content = String(file.content ?? "");
    if (used + content.length > CONTEXT_BUDGET) {
      parts.push(`--- ${file.path} (${content.length} chars, not included) ---`);
      continue;
    }
    used += content.length;
    parts.push(`--- ${file.path} (${content.length} chars) ---\n${content.slice(0, 1200)}`);
  }
  return parts.join("\n\n") || "(no files yet)";
}

export function memoryBrief(memory) {
  const lines = [];
  if (memory?.context) lines.push(`Project context: ${memory.context}`);
  if (memory?.requirements?.length) lines.push(`Requirements: ${memory.requirements.slice(0, 12).join(" · ")}`);
  if (memory?.decisions?.length) lines.push(`Decisions: ${memory.decisions.slice(-8).map((item) => item.text).join(" · ")}`);
  if (memory?.known_issues?.length) lines.push(`Known issues: ${memory.known_issues.slice(-6).map((item) => item.text).join(" · ")}`);
  if (memory?.completed?.length) lines.push(`Already done: ${memory.completed.slice(-12).map((item) => `${item.key} ${item.title}`).join(" · ")}`);
  if (memory?.position) lines.push(`Last execution point: ${memory.position}`);
  return lines.join("\n");
}

function projectBrief(project, files) {
  if (!project) return "No project is attached to this conversation.";
  return [
    `Project: ${project.name} (${project.type === "webapp" ? "web application" : "website"})`,
    project.description ? `Owner's brief: ${project.description}` : "",
    `Files:\n${fileBrief(files)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function intentPrompt({ prompt, project, files, memory, context }) {
  const contextBlock = buildContextBlock(context);
  return [
    "You are the intent analyzer of NEXUS ONE, an intelligence workspace for owners who are not technical.",
    "Read the owner's message against the conversation, then describe what is really being asked before anything runs.",
    "Rules:",
    "- Write goal, requirements, constraints, reference, prior_goal and deliverable in the owner's language.",
    "- act is the kind of move the owner made: request, question, continue, correct, reject, approve, hint, refer, switch_topic or cancel.",
    "- A refusal is never approval: \"ماشي هكا\", \"ما عجبنيش\", \"غلط\" mean the earlier result is not accepted, so act is reject even when the message looks like a short answer.",
    "- A stop is its own act: \"وقف\", \"حبس\", \"ما تكملش\", \"stop\" mean cancel. Never turn a stop into a new request.",
    "- A short message is not approval or refusal by itself: the conversation decides. Only these explicit words carry that meaning.",
    "- A short message is read through the conversation: CV after a résumé discussion means the résumé, never an explanation of the abbreviation. Never explain a word the conversation already settles.",
    "- continue means carry on the earlier work: fill prior_goal with it and keep that goal.",
    "- correct and reject mean the previous result is not accepted: prior_goal says what is being corrected and goal says what must change.",
    "- refer means the message points at something earlier: fill reference with the exact earlier item (a reply, a task, a file, a section) and reference_kind accordingly. Never leave reference empty when the conversation contains that item.",
    "- When a file is attached without text, its purpose comes from the conversation; reference_kind is attachment when the message is only about that file.",
    "- switch_topic means a new subject: do not carry the old subject into goal, requirements or deliverable.",
    "- approve means the owner accepts what was proposed: continue from it instead of planning it again.",
    "- hint means an indirect wish: infer it from the conversation and state it plainly in goal.",
    "- tone is an estimate of how the owner sounds, never a fact about them: label, confidence between 0 and 1, and the words that led you to it.",
    "- missing lists only information without which the deliverable would be wrong. A sensible default or the project brief counts as answered.",
    "- ready is false only when missing is not empty AND the answer changes what gets built, or when a reference cannot be identified.",
    "- questions holds at most 3 short questions, only when ready is false. If a reference is unclear, ask which item is meant.",
    "- answer is filled only when type is question: the complete, useful answer.",
    "- complexity: simple for one small change, medium for a few connected steps, large for a whole page or application.",
    memoryBrief(memory) ? `\nWhat the brain already knows:\n${memoryBrief(memory)}` : "",
    contextBlock ? `\nWhat this message is attached to:\n${contextBlock}` : "\nThere is no earlier conversation in this thread.",
    `\n${projectBrief(project, files)}`,
    `\nOwner's message:\n${prompt || "(no text, only the files listed above)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function plannerPrompt({ prompt, intent, memory, project, files, capabilities }) {
  const count = intent?.complexity === "simple" ? "1 to 2" : intent?.complexity === "large" ? "6 to 10" : "3 to 5";
  return [
    "You are the strategic planner and task decomposer of NEXUS ONE.",
    "Turn the request into a directed acyclic graph of small tasks that a single worker can execute alone.",
    "Rules:",
    `- Use ${count} tasks for this request. Never pad the plan and never merge unrelated work.`,
    "- Each task is executed by a worker that sees the project files but not this plan: description must say exactly what to change, expected must say what exists afterwards.",
    "- depends_on holds the keys that must finish first. No cycles, never the task itself.",
    "- priority 1 runs first. Tasks without dependencies start immediately.",
    "- kind assistant edits project files. kind computer only when a shell command is genuinely needed, and then fill command.",
    `- Tools available right now: the assistant file editor ${project ? "can write this project's files" : "has no project to write"}; the virtual computer is ${capabilities?.computer ? "connected" : "NOT connected"}.`,
    capabilities?.computer
      ? "- needs_computer stays false and blocked_reason stays empty."
      : "- The virtual computer is offline: never create a task with kind computer.\n- When the same result can be reached by writing project files, plan assistant tasks only.\n- When the request can only be done on the computer (installing, running commands, browsing its desktop), set needs_computer true, write blocked_reason in the owner's language, and return an empty tasks list.",
    "- validation holds 1 to 3 machine checks: file_exists, contains (path + value), not_contains, min_files (value is a number), html_title.",
    "- A check must verify something this exact task writes, using text the description names. For CSS, prefer file_exists or a selector/class the description states; never require a property the task was not told to write.",
    "- The page must still work after every task, and must be finished at the last one.",
    "- Write titles, descriptions and expected in the owner's language.",
    "- success lists the criteria the whole plan must meet.",
    memoryBrief(memory) ? `\nWhat the brain already knows:\n${memoryBrief(memory)}` : "",
    intent?.tone?.label && intent.tone.label !== "neutral"
      ? `\nThe owner's tone reads as ${intent.tone.label} (an estimate, confidence ${intent.tone.confidence}). Adapt the wording of the plan and the final reply to it. Never mention the tone.`
      : "",
    `\nUnderstood request:\n${JSON.stringify({ type: intent?.type, act: intent?.act, goal: intent?.goal, reference: intent?.reference, prior_goal: intent?.prior_goal, requirements: intent?.requirements, deliverable: intent?.deliverable, constraints: intent?.constraints })}`,
    `\n${projectBrief(project, files)}`,
    `\nOwner's message:\n${prompt}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function recoveryPrompt({ task, tasks, memory, intent }) {
  return [
    "You are the recovery manager of NEXUS ONE. One task of an approved plan failed.",
    "Choose a different strategy. Never repeat the same failed operation unchanged.",
    "- replace: 1 to 3 replacement tasks that reach the same expected result another way.",
    "- skip: the goal can still be met without this task.",
    "- abort: the plan cannot be completed honestly.",
    "If the failed task is already a replacement (its key ends with -R1, -R2...), you must not replace it again.",
    `\nGoal: ${intent?.goal ?? ""}`,
    `Failed task ${task?.key}: ${task?.title}`,
    `What it had to do: ${task?.description ?? ""}`,
    `Expected result: ${task?.expected ?? ""}`,
    `Failure reported: ${task?.error ?? "unknown"}`,
    `\nThe whole plan:\n${(tasks ?? []).map((item) => `${item.key} [${item.status}] ${item.title}${item.depends_on?.length ? ` (after ${item.depends_on.join(", ")})` : ""}`).join("\n")}`,
    memoryBrief(memory) ? `\nWhat the brain already knows:\n${memoryBrief(memory)}` : "",
    "\nWrite the reason and the replacement tasks in the owner's language.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function taskPrompt(task) {
  const rules = (task.validation ?? [])
    .map((rule) => (rule.path ? `${rule.type} ${rule.path}${rule.value ? ` = ${rule.value}` : ""}` : `${rule.type} ${rule.value ?? ""}`))
    .join(" · ");
  return [
    `You are NEXUS ONE executing ONE task of an approved plan: ${task.key} ${task.title}.`,
    `What to do: ${task.description}`,
    task.expected ? `Expected result: ${task.expected}` : "",
    rules ? `Acceptance checks the result must pass: ${rules}` : "",
    "Do only this task. Do not start the next task of the plan.",
    "Write every change into `edits` as the complete new file content, and keep the page working.",
    "The plan steps describe this task only.",
  ]
    .filter(Boolean)
    .join("\n");
}