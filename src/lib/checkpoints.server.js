import { languageForPath } from "@/lib/assistant-tools.server";

/**
 * Checkpoint storage.
 *
 * A snapshot is a small header (ProjectCheckpoint) plus one CheckpointFile row
 * per file. Keeping file bodies out of the header is what lets a large project
 * be snapshotted: the header stays tiny, and each row stays under the field
 * limit on its own.
 */

const MAX_FILES = 200;
const MAX_FILE_CHARS = 60000;

export async function takeSnapshot(sb, projectId, { label, reason, source = "assistant", runId, ownerId, files }) {
  const rows = (files ?? []).slice(0, MAX_FILES).map((file) => ({
    path: file.path,
    language: file.language ?? languageForPath(file.path),
    content: String(file.content ?? "").slice(0, MAX_FILE_CHARS),
    revision: file.revision ?? 0,
  }));
  const size = rows.reduce((total, row) => total + row.content.length, 0);

  const header = await sb.entities.ProjectCheckpoint.create({
    project_id: projectId,
    owner_id: ownerId,
    label: String(label ?? "Snapshot").slice(0, 120),
    reason,
    source,
    task_run_id: runId,
    file_count: rows.length,
    size,
  });

  if (rows.length) {
    await sb.entities.CheckpointFile.bulkCreate(
      rows.map((row) => ({
        checkpoint_id: header.id,
        project_id: projectId,
        owner_id: ownerId,
        path: row.path,
        language: row.language,
        content: row.content,
        size: row.content.length,
        revision: row.revision,
      }))
    );
  }

  return header;
}

/** Reads a snapshot, preferring the per-file rows and falling back to legacy embedded files. */
export async function loadSnapshot(sb, checkpoint) {
  const page = await sb.entities.CheckpointFile.filter({ checkpoint_id: checkpoint.id }, { limit: 200 });
  const rows = page.items ?? [];
  if (rows.length) {
    return {
      files: rows.map((row) => ({ path: row.path, language: row.language, content: row.content ?? "" })),
      source: "rows",
    };
  }
  return { files: checkpoint.files ?? [], source: "embedded" };
}