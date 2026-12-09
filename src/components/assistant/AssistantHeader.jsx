import { Link } from "@tanstack/react-router";
import { FolderKanban } from "lucide-react";

export default function AssistantHeader({ onNew, onOpenHistory, project }) {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-border bg-white/80 px-3 py-2.5 backdrop-blur sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-gradient text-white">
          <span className="text-[11px] font-bold">N</span>
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold text-foreground">AI Assistant</p>
          <p className="flex items-center gap-1 truncate text-[10.5px] text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
            Assistant connected · execution engine offline
          </p>
        </div>
        {project && (
          <Link
            to="/creator"
            search={{ project: project.id }}
            className="ml-1 hidden items-center gap-1 rounded-full border border-border bg-white px-2 py-0.5 text-[10.5px] font-semibold text-foreground hover:bg-muted sm:flex"
          >
            <FolderKanban size={10} /> <span className="max-w-[140px] truncate">{project.name}</span>
          </Link>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition-colors hover:bg-muted"
        >
          History
        </button>
        <button
          type="button"
          onClick={onNew}
          className="rounded-xl bg-brand-gradient px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-[0_8px_20px_-12px_rgba(57,120,246,0.9)]"
        >
          New chat
        </button>
      </div>
    </header>
  );
}