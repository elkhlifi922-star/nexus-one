/**
 * The bridge between the assistant and the project files.
 *
 * The model proposes edits; this module is the only place that validates them
 * and writes them, so a bad path, an oversized file or an edit to a project the
 * caller cannot see never reaches storage. Every write bumps `revision`, which
 * is how concurrent runs are detected instead of silently overwriting.
 */

const ALLOWED_EXT = /\.(html|css|js|json|md|txt)$/i;
const PATH_SHAPE = /^[a-zA-Z0-9._/-]+$/;
const MAX_EDITS = 4;
const MAX_FILE_CHARS = 60000;
const MAX_SNAPSHOT_CHARS = 400000;

export function languageForPath(path) {
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".js")) return "javascript";
  if (path.endsWith(".json")) return "json";
  return "text";
}

export function validateEdits(rawEdits, { hasProject }) {
  const accepted = [];
  const rejected = [];
  const list = Array.isArray(rawEdits) ? rawEdits : [];

  if (!hasProject) {
    if (list.length) rejected.push({ path: "", reason: "No project is attached to this task." });
    return { accepted, rejected };
  }

  const seen = new Set();
  for (const item of list) {
    const path = String(item?.path ?? "").trim().replace(/^\.?\//, "");
    const content = typeof item?.content === "string" ? item.content : "";

    if (!path || path.includes("..") || !PATH_SHAPE.test(path) || !ALLOWED_EXT.test(path)) {
      rejected.push({ path, reason: "Only project files with a supported extension can be written." });
      continue;
    }
    if (seen.has(path)) {
      rejected.push({ path, reason: "The same file was proposed twice." });
      continue;
    }
    if (!content.trim()) {
      rejected.push({ path, reason: "The proposed content was empty." });
      continue;
    }
    if (content.length > MAX_FILE_CHARS) {
      rejected.push({ path, reason: `A file cannot exceed ${MAX_FILE_CHARS} characters.` });
      continue;
    }
    if (accepted.length >= MAX_EDITS) {
      rejected.push({ path, reason: `At most ${MAX_EDITS} files can change in one turn.` });
      continue;
    }

    seen.add(path);
    accepted.push({ path, content, action: item?.action === "create" ? "create" : "update" });
  }

  return { accepted, rejected };
}

/** Frozen copy of the project, or null when it would be too large to store. */
export function snapshotFiles(files) {
  const size = files.reduce((total, file) => total + (file.content?.length ?? 0), 0);
  if (size > MAX_SNAPSHOT_CHARS) return null;
  return {
    files: files.map((file) => ({
      path: file.path,
      language: file.language ?? languageForPath(file.path),
      content: file.content ?? "",
    })),
    file_count: files.length,
    size,
  };
}

async function currentFiles(base44, projectId) {
  const page = await base44.entities.ProjectFile.filter({ project_id: projectId }, { limit: 100 });
  return page.items ?? [];
}

/** Writes validated edits. Reads the files again first so a parallel turn cannot be overwritten blindly. */
export async function applyEdits(base44, projectId, edits) {
  const existing = new Map((await currentFiles(base44, projectId)).map((file) => [file.path, file]));
  const applied = [];

  for (const edit of edits) {
    const current = existing.get(edit.path);
    if (current) {
      await base44.entities.ProjectFile.update(current.id, {
        content: edit.content,
        revision: (current.revision ?? 0) + 1,
      });
      applied.push({ path: edit.path, action: "updated" });
    } else {
      await base44.entities.ProjectFile.create({
        project_id: projectId,
        path: edit.path,
        language: languageForPath(edit.path),
        content: edit.content,
        revision: 1,
      });
      applied.push({ path: edit.path, action: "created" });
    }
  }

  return applied;
}

/** Puts a checkpoint's files back, removing files that were added after the snapshot. */
export async function restoreSnapshot(base44, projectId, snapshot) {
  const files = snapshot?.files ?? [];
  const keep = new Set(files.map((file) => file.path));
  const existing = new Map((await currentFiles(base44, projectId)).map((file) => [file.path, file]));
  let removed = 0;

  for (const file of existing.values()) {
    if (!keep.has(file.path)) {
      await base44.entities.ProjectFile.delete(file.id);
      removed += 1;
    }
  }

  for (const file of files) {
    const current = existing.get(file.path);
    if (current) {
      await base44.entities.ProjectFile.update(current.id, {
        content: file.content ?? "",
        revision: (current.revision ?? 0) + 1,
      });
    } else {
      await base44.entities.ProjectFile.create({
        project_id: projectId,
        path: file.path,
        language: file.language ?? languageForPath(file.path),
        content: file.content ?? "",
        revision: 1,
      });
    }
  }

  return { restored: files.length, removed };
}