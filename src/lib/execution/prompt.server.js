/**
 * Prompt assembly for a run.
 *
 * The model is asked for one structured object: a reply for the owner, the plan
 * it followed, and the complete new content of every file it wants written.
 * Nothing in here talks to a provider or touches storage.
 */

const CONTEXT_BUDGET = 14000;

export const TURN_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "The answer to the owner, in their language." },
    steps: {
      type: "array",
      description:
        "3 to 5 short steps describing how the goal is executed. Titles are imperative instructions, never a claim of completed work.",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short imperative step title, max 8 words, e.g. 'Update the headline'." },
          detail: { type: "string", description: "One sentence describing what the step does." },
        },
        required: ["title", "detail"],
      },
    },
    edits: {
      type: "array",
      description:
        "Project files to write. Return the COMPLETE new content of each file. Empty when the owner did not ask for a change to the project.",
      items: {
        type: "object",
        properties: {
          path: { type: "string", description: "Existing or new project file path, e.g. index.html" },
          action: { type: "string", enum: ["create", "update"] },
          content: { type: "string", description: "The full new file content." },
        },
        required: ["path", "action", "content"],
      },
    },
  },
  required: ["reply", "steps", "edits"],
};

function projectContext(project, files) {
  let used = 0;
  const parts = [];
  for (const file of files) {
    const content = String(file.content ?? "").slice(0, 5000);
    if (used + content.length > CONTEXT_BUDGET) break;
    used += content.length;
    parts.push(`--- ${file.path} ---\n${content}`);
  }
  return [
    `Project: ${project.name} (${project.type === "webapp" ? "web application" : "website"})`,
    project.description ? `Owner's brief: ${project.description}` : "",
    `Files in the project:\n${parts.join("\n\n") || "(no files yet)"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildAssistantPrompt({ run, project, files }) {
  const payload = run.payload ?? {};
  const prompt = String(payload.prompt ?? run.goal ?? "");
  const history = payload.history ?? [];
  const memoryContext = String(payload.context ?? "");
  const attachmentNames = payload.attachmentNames ?? [];

  return [
    "You are NEXUS ONE, an intelligence workspace assistant for founders and business owners who are not technical.",
    "Rules:",
    "- Answer in the same language the owner writes in. Clear, concrete, calm. No jargon.",
    "- You are not running a shell and you are not operating the virtual computer: never claim you opened, browsed, downloaded or executed anything there.",
    "- Plan steps are instructions, not a report: write each title in the imperative (\"Update the headline\"), never in the past tense.",
    project
      ? "- You CAN change this project's files. Put every change in `edits` as the complete new file content, and say in the reply which files you changed. Only change files when the owner asks for a change to the project or when the plan requires it. Keep the page self-contained: index.html plus optional styles.css and app.js, no build step, no external framework."
      : "- No project is attached to this conversation, so `edits` must be empty.",
    project ? projectContext(project, files) : "",
    history.length
      ? `\nConversation so far:\n${history.map((item) => `${item.role === "user" ? "Owner" : "NEXUS ONE"}: ${item.content}`).join("\n")}`
      : "",
    memoryContext ? `\nWhat this project already decided:\n${memoryContext}` : "",
    attachmentNames.length ? `\nAttached files (names only): ${attachmentNames.join(", ")}` : "",
    `\nOwner's message:\n${prompt}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function normalizeSteps(steps, state) {
  return (Array.isArray(steps) ? steps : [])
    .filter((step) => step && step.title)
    .slice(0, 6)
    .map((step) => ({ title: String(step.title), detail: String(step.detail ?? ""), state }));
}