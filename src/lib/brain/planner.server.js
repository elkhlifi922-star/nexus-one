import { runStructured } from "@/lib/ai-provider.server";
import { PLAN_SCHEMA, plannerPrompt } from "./prompts.server";

/**
 * Strategic planner and task decomposer.
 *
 * The model proposes the plan; this module turns it into a graph that can
 * actually run: unique keys, dependencies that exist, no cycles, and a task
 * count that follows the complexity of the request instead of a fixed four steps.
 */

const MAX_TASKS = 10;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export async function buildPlan(client, { prompt, intent, memory, project, files, capabilities }) {
  const { parsed } = await runStructured(client, {
    prompt: plannerPrompt({ prompt, intent, memory, project, files, capabilities }),
    schema: PLAN_SCHEMA,
  });
  return normalizePlan(parsed);
}

export function normalizePlan(parsed) {
  const raw = Array.isArray(parsed?.tasks) ? parsed.tasks : [];
  const tasks = [];
  const keys = new Set();

  for (let index = 0; index < raw.length && tasks.length < MAX_TASKS; index += 1) {
    const task = normalizeTask(raw[index], index);
    if (!task || keys.has(task.key)) continue;
    keys.add(task.key);
    tasks.push({ ...task, order: tasks.length, status: "pending" });
  }

  // Dependencies must point at a task in this plan, never at itself.
  for (const task of tasks) {
    task.depends_on = task.depends_on.filter((key) => key !== task.key && keys.has(key));
  }
  // A chain that comes back to its own task is a cycle: that edge is dropped.
  for (const task of tasks) {
    if (reaches(tasks, task.key, task.key, new Set())) task.depends_on = [];
  }

  return {
    objective: String(parsed?.objective ?? "").slice(0, 600),
    success: (Array.isArray(parsed?.success) ? parsed.success : []).map((item) => String(item)).slice(0, 8),
    // The plan says what it needs; the controller checks that against the tools
    // this workspace really has before a single task row exists.
    needs_computer: parsed?.needs_computer === true,
    blocked_reason: String(parsed?.blocked_reason ?? "").slice(0, 400),
    tasks,
  };
}

function reaches(tasks, key, target, seen) {
  if (seen.has(key)) return false;
  seen.add(key);
  const task = tasks.find((item) => item.key === key);
  if (!task) return false;
  for (const dependency of task.depends_on ?? []) {
    if (dependency === target) return true;
    if (reaches(tasks, dependency, target, seen)) return true;
  }
  return false;
}

export function normalizeTask(item, index) {
  if (!item || !item.title) return null;
  const command = String(item.command ?? "").slice(0, 400);
  return {
    key: String(item.key || `T${index + 1}`)
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "")
      .slice(0, 14),
    title: String(item.title).slice(0, 160),
    description: String(item.description ?? item.title).slice(0, 1400),
    expected: String(item.expected ?? "").slice(0, 600),
    depends_on: (Array.isArray(item.depends_on) ? item.depends_on : [])
      .map((key) => String(key).trim().toUpperCase())
      .filter(Boolean),
    priority: clamp(Number(item.priority) || index + 1, 1, 9),
    // A computer task without a command is an edit task.
    kind: item.kind === "computer" && command ? "computer" : "assistant",
    command,
    validation: normalizeValidation(item.validation),
  };
}

export function normalizeValidation(value) {
  return (Array.isArray(value) ? value : [])
    .filter((rule) => rule && rule.type)
    .slice(0, 3)
    .map((rule) => ({
      type: String(rule.type),
      path: rule.path ? String(rule.path).slice(0, 200) : "",
      value: rule.value !== undefined && rule.value !== null ? String(rule.value).slice(0, 400) : "",
    }));
}