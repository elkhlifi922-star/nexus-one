import { FileCode2, ShieldCheck } from "lucide-react";

/** Files a turn actually wrote to the project, and the snapshot taken before it. */
export default function AppliedFiles({ files = [], checkpointId }) {
  if (!files.length) return null;

  return (
    <div className="mt-2 rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-2">
      <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-emerald-800">
        <FileCode2 size={11} /> Written to the project
      </p>
      <ul className="mt-1 space-y-0.5">
        {files.map((file) => (
          <li key={file.path} className="flex items-center justify-between gap-2 text-[11.5px] text-emerald-900">
            <span className="truncate font-mono">{file.path}</span>
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
              {file.action}
            </span>
          </li>
        ))}
      </ul>
      {checkpointId ? (
        <p className="mt-1.5 flex items-center gap-1 text-[10px] text-emerald-700/80">
          <ShieldCheck size={10} /> A checkpoint was saved before these changes.
        </p>
      ) : null}
    </div>
  );
}