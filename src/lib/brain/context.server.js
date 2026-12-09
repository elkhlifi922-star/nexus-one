/**
 * Context resolver.
 *
 * Before anything runs, this module decides what the new message is attached to:
 * the recent conversation, the previous plan and its unfinished tasks, the files
 * sent with the message, and the reference markers the owner actually used
 * (هذا، هادي، داكشي، بحالو، كمل، عاود، صلح...).
 *
 * It is deterministic and costs no model call: the analyzer only receives the
 * compact context selected here, never the whole chat.
 */

const HISTORY_LIMIT = 12;
const MESSAGE_CHARS = 700;

// Order matters: the first kind found becomes the hint handed to the model.
const MARKERS = [
  { kind: "cancel", pattern: /(^|\s)(وقف|حبس|توقف|طفي|ما\s*تكملش|ما\s*تزيدش|\bstop\b|\bcancel\b|\babort\b)/i },
  { kind: "reject", pattern: /(ماشي هكا|ماشي هاكا|ماشي هادا|ماشي صحيح|غير هكا|ما عجبنيش|غلط|\bnot like that\b|\bthat is wrong\b|\bthat's wrong\b)/i },
  { kind: "continue", pattern: /(كمل|كمّل|كملها|تابع|واصل|\bcontinue\b|\bcarry on\b|\bgo on\b)/i },
  { kind: "correct", pattern: /(صلح|صحح|بدل|عدل|غير ليا|\bfix\b|\bcorrect\b)/i },
  { kind: "repeat", pattern: /(عاود|عاودي|صيفط ليا|صيفط لي|رجّع|رجع ليا|\bagain\b|\bresend\b)/i },
  { kind: "refer", pattern: /(هذا|هادي|هاد|هاذ|داك|داكشي|داك الش|بحالو|بحالها|كيفو|كما هو|\bthis one\b|\bthat one\b|\bsame as\b)/i },
  { kind: "approve", pattern: /^(واخا|صافي|مزيان|ايوا|أيوا|نعم|yes|ok|okay|good|perfect)\b/i },
];

const OPEN_STATUSES = ["pending", "running", "failed", "blocked"];

function compactHistory(history) {
  return (Array.isArray(history) ? history : [])
    .filter((item) => item && item.role && String(item.content ?? "").trim())
    .slice(-HISTORY_LIMIT)
    .map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.content).slice(0, MESSAGE_CHARS),
    }));
}

function openTasksOf(prior) {
  return (prior?.tasks ?? []).filter((task) => OPEN_STATUSES.includes(task.status));
}

/** Pure part: turns what we know into the context object the analyzer reads. */
export function resolveContext({ prompt, history = [], prior = null, attachments = [] }) {
  const text = String(prompt ?? "");
  const markers = MARKERS.filter((marker) => marker.pattern.test(text)).map((marker) => marker.kind);
  const compact = compactHistory(history);
  const openTasks = openTasksOf(prior);

  return {
    actHint: markers[0] ?? null,
    markers,
    history: compact,
    prior: prior
      ? {
          runId: prior.runId ?? "",
          goal: String(prior.goal ?? "").slice(0, 400),
          status: String(prior.status ?? ""),
          reply: String(prior.reply ?? "").slice(0, 400),
          tasks: (prior.tasks ?? []).slice(0, 20),
        }
      : null,
    openTasks,
    attachments: (Array.isArray(attachments) ? attachments : []).filter(Boolean).slice(0, 10),
    hasContext: Boolean(compact.length || prior),
  };
}

/** Loads the real context of a conversation: messages and the earlier plan. */
export async function loadConversationContext(client, { threadId, runId, history, prompt, attachments }) {
  let messages = [];

  if (threadId) {
    const page = await client.entities.Message
      .filter({ thread_id: threadId }, { sort: "created_date", limit: 40 })
      .catch(() => ({ items: [] }));
    messages = (page.items ?? []).filter((message) => message.run_id !== runId);
  }
  if (!messages.length) messages = Array.isArray(history) ? history : [];

  let prior = null;
  if (threadId) {
    const runs = await client.entities.TaskRun
      .filter({ thread_id: threadId, kind: "brain" }, { sort: "-created_date", limit: 4 })
      .catch(() => ({ items: [] }));
    const previous = (runs.items ?? []).find((item) => item.id !== runId);

    if (previous) {
      const tasks = await client.entities.PlanTask
        .filter({ brain_run_id: previous.id }, { sort: "order", limit: 20 })
        .catch(() => ({ items: [] }));
      prior = {
        runId: previous.id,
        goal: previous.goal ?? "",
        status: previous.status ?? "",
        reply: previous.reply ?? "",
        tasks: (tasks.items ?? []).map((task) => ({ key: task.key, title: task.title, status: task.status })),
      };
    }
  }

  return resolveContext({ prompt, history: messages, prior, attachments });
}

/** The compact block the analyzer reads, instead of the whole conversation. */
export function buildContextBlock(context) {
  if (!context) return "";
  const parts = [];

  if (context.history?.length) {
    parts.push(
      `Conversation so far:\n${context.history
        .map((item) => `${item.role === "user" ? "Owner" : "NEXUS ONE"}: ${item.content}`)
        .join("\n")}`
    );
  }

  if (context.prior) {
    const open = context.openTasks ?? [];
    parts.push(
      [
        `Earlier plan in this conversation (${context.prior.status}): ${context.prior.goal}`,
        context.prior.reply ? `Its last answer: ${context.prior.reply}` : "",
        context.prior.tasks?.length
          ? `Tasks: ${context.prior.tasks.map((task) => `${task.key} ${task.title} [${task.status}]`).join(" · ")}`
          : "",
        open.length ? `Unfinished tasks: ${open.map((task) => `${task.key} ${task.title}`).join(" · ")}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  if (context.attachments?.length) parts.push(`Files sent with this message: ${context.attachments.join(", ")}`);
  if (context.markers?.length) parts.push(`Reference words found in this message: ${context.markers.join(", ")}`);

  return parts.join("\n\n");
}