import { Link } from "@tanstack/react-router";
import { ArrowLeft, Play, FlaskConical, Rocket, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS = {
  scaffold: { label: "Scaffold", className: "bg-muted text-muted-foreground" },
  in_progress: { label: "In progress", className: "bg-amber-50 text-amber-700" },
  ready: { label: "Ready", className: "bg-blue-50 text-blue-700" },
  published: { label: "Published", className: "bg-emerald-50 text-emerald-700" },
};

function ActionButton({ icon: Icon, label, onClick, primary, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title || label}
      className={cn(
        "flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold transition-all duration-200",
        primary
          ? "bg-brand-gradient text-white shadow-[0_8px_20px_-12px_rgba(57,120,246,0.9)] hover:scale-[1.02]"
          : "border border-border bg-white text-foreground hover:bg-muted"
      )}
    >
      <Icon size={13} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export default function WorkspaceHeader({ project, onRun, onTest, onPublish }) {
  const status = STATUS[project?.status] ?? STATUS.scaffold;

  return (
    <header className="border-b border-border bg-white/80 backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/projects"
            aria-label="Back to projects"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft size={14} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-[13.5px] font-bold text-foreground">{project?.name || "Project"}</p>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide",
                  status.className
                )}
              >
                {status.label}
              </span>
            </div>
            <p className="truncate text-[10.5px] text-muted-foreground">
              {project?.type === "webapp" ? "Web app" : "Website"} · assistant can edit files
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {project?.id ? (
            <Link
              to="/assistant"
              search={{ project: project.id }}
              title="Ask the assistant to change this project"
              aria-label="Open the assistant for this project"
              className="flex items-center gap-1.5 rounded-xl border border-border bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <Sparkles size={13} />
              <span className="hidden sm:inline">Assistant</span>
            </Link>
          ) : null}
          <ActionButton icon={Play} label="Run" onClick={onRun} />
          <ActionButton icon={FlaskConical} label="Test" onClick={onTest} />
          <ActionButton icon={Rocket} label="Publish" onClick={onPublish} primary />
        </div>
      </div>
    </header>
  );
}