import { runStructured } from "@/lib/ai-provider.server";
import { RECOVERY_SCHEMA, recoveryPrompt } from "./prompts.server";
import { normalizeTask } from "./planner.server";

/**
 * Recovery manager.
 *
 * A failed task never runs again unchanged: the model has to propose a different
 * route, and a replacement that fails too is not replaced a second time.
 */

export async function proposeRecovery(client, { task, tasks, memory, intent }) {
  const { parsed } = await runStructured(client, {
    prompt: recoveryPrompt({ task, tasks, memory, intent }),
    schema: RECOVERY_SCHEMA,
  });
  return normalizeRecovery(parsed, task);
}

export function normalizeRecovery(parsed, failedTask) {
  const alreadyReplacement = /-R\d+[a-z]?$/i.test(String(failedTask?.key ?? ""));
  let strategy = ["replace", "skip", "abort"].includes(parsed?.strategy) ? parsed.strategy : "abort";
  if (alreadyReplacement && strategy !== "abort") strategy = "abort";

  const tasks =
    strategy === "replace"
      ? (Array.isArray(parsed?.tasks) ? parsed.tasks : [])
          .map((item, index) => {
            const task = normalizeTask(item, index);
            if (!task) return null;
            // A file task is never recovered by running a shell command.
            if (failedTask?.kind !== "computer") {
              task.kind = "assistant";
              task.command = "";
            }
            return task;
          })
          .filter(Boolean)
          .slice(0, 3)
      : [];

  if (strategy === "replace" && !tasks.length) strategy = "abort";

  return {
    strategy,
    reason: String(parsed?.reason ?? "").slice(0, 400),
    tasks,
  };
}