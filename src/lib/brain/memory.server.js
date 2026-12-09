/**
 * Memory manager.
 *
 * Two separate memories: one per project (requirements, decisions, known issues,
 * finished tasks, last execution point) and one per conversation. The brain reads
 * this compact record instead of the whole chat.
 */

const nowIso = () => new Date().toISOString();
const keepLast = (items) => (Array.isArray(items) ? items.slice(-20) : []);

function scopeOf({ projectId, threadId }) {
  return projectId
    ? { scope: "project", project_id: projectId, thread_id: threadId ?? "" }
    : { scope: "thread", project_id: "", thread_id: threadId ?? "" };
}

export async function loadMemory(client, { projectId, threadId, ownerId }) {
  const base = {
    ...scopeOf({ projectId, threadId }),
    owner_id: ownerId,
    context: "",
    requirements: [],
    decisions: [],
    known_issues: [],
    completed: [],
    position: "",
  };
  if (!projectId && !threadId) return base;

  const query = projectId ? { scope: "project", project_id: projectId } : { scope: "thread", thread_id: threadId };
  const page = await client.entities.BrainMemory.filter(query, { limit: 1 }).catch(() => ({ items: [] }));
  return (page.items ?? [])[0] ?? base;
}

async function save(client, memory, patch) {
  const payload = {
    scope: memory.scope,
    project_id: memory.project_id || "",
    thread_id: memory.thread_id || "",
    owner_id: memory.owner_id,
    context: patch.context ?? memory.context ?? "",
    requirements: keepLast(patch.requirements ?? memory.requirements),
    decisions: keepLast(patch.decisions ?? memory.decisions),
    known_issues: keepLast(patch.known_issues ?? memory.known_issues),
    completed: keepLast(patch.completed ?? memory.completed),
    position: patch.position ?? memory.position ?? "",
  };
  if (memory.id) return client.entities.BrainMemory.update(memory.id, payload).catch(() => null);
  return client.entities.BrainMemory.create(payload).catch(() => null);
}

export async function rememberPlan(client, ctx, { requirements, objective, deliverable }) {
  const memory = await loadMemory(client, ctx);
  const decisions = [...(memory.decisions ?? [])];
  if (objective) decisions.push({ at: nowIso(), text: String(objective).slice(0, 300) });
  return save(client, memory, {
    requirements: [...new Set([...(memory.requirements ?? []), ...(requirements ?? [])])].slice(0, 12),
    decisions,
    context: [deliverable, objective].filter(Boolean).join(" · ").slice(0, 600),
  });
}

export async function appendCompleted(client, ctx, { key, title }) {
  const memory = await loadMemory(client, ctx);
  return save(client, memory, {
    completed: [...(memory.completed ?? []), { key, title, at: nowIso() }],
    position: `${key} ${title}`.slice(0, 200),
  });
}

export async function appendIssue(client, ctx, text) {
  const memory = await loadMemory(client, ctx);
  return save(client, memory, {
    known_issues: [...(memory.known_issues ?? []), { at: nowIso(), text: String(text).slice(0, 400) }],
  });
}

export async function setPosition(client, ctx, position) {
  const memory = await loadMemory(client, ctx);
  return save(client, memory, { position: String(position).slice(0, 200) });
}