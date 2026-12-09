import { useEffect, useState } from "react";
import { History, Info, ShieldAlert, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import CheckpointList from "@/components/creator/CheckpointList";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Project", icon: Info },
  { id: "history", label: "History", icon: History },
  { id: "issues", label: "Issues", icon: ShieldAlert },
];

const KIND_ICON = {
  created: "•",
  saved: "•",
  run: "▶",
  tested: "✓",
  error: "!",
  file_added: "+",
  file_removed: "−",
  renamed: "✎",
};

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ProjectPanel({
  project,
  projectId,
  files,
  activity,
  checks,
  testing,
  onRename,
  onDelete,
  onTest,
  onRestored,
}) {
  const [tab, setTab] = useState("overview");
  const [name, setName] = useState(project?.name ?? "");

  useEffect(() => {
    if (checks) setTab("issues");
  }, [checks]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex border-b border-border">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-[11px] font-semibold transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon size={12} /> {item.label}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "overview" && (
          <div className="space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Description</p>
              <p className="mt-1 text-[12px] leading-relaxed text-foreground/85">
                {project?.description || "No description yet."}
              </p>
            </div>

            <dl className="space-y-1.5 rounded-xl border border-border bg-muted/30 p-2.5">
              <Row label="Type" value={project?.type === "webapp" ? "Web app" : "Website"} />
              <Row label="Files" value={String(files.length)} />
              <Row label="Created" value={formatDate(project?.created_date)} />
              <Row label="Build engine" value="Not connected" />
            </dl>

            <div>
              <label htmlFor="project-name" className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                Rename
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  id="project-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-input bg-white px-2 py-1.5 text-[12px] outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={!name.trim() || name.trim() === project?.name}
                  onClick={() => onRename(name.trim())}
                  className="rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-30"
                >
                  Save
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onDelete}
              className="w-full rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11.5px] font-semibold text-red-600 transition-colors hover:bg-red-100"
            >
              Delete project
            </button>
          </div>
        )}

        {tab === "history" && (
          <div className="space-y-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Checkpoints</p>
              <div className="mt-1.5">
                <CheckpointList projectId={projectId} onRestored={onRestored} />
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Activity</p>
              <ul className="mt-1.5 space-y-2">
                {activity.length === 0 && <Empty text="Nothing has happened yet." />}
            {activity.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-border p-2.5">
                <div className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-bold",
                      entry.kind === "error" ? "bg-red-50 text-red-600" : "bg-accent text-primary"
                    )}
                  >
                    {KIND_ICON[entry.kind] ?? "•"}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold leading-snug text-foreground">{entry.message}</p>
                    {entry.detail ? (
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{entry.detail}</p>
                    ) : null}
                    <p className="mt-1 text-[10px] text-muted-foreground/70">{formatDate(entry.created_date)}</p>
                  </div>
                </div>
              </li>
            ))}
              </ul>
            </div>
          </div>
        )}

        {tab === "issues" && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onTest}
              disabled={testing}
              className="w-full rounded-lg bg-brand-gradient px-2.5 py-2 text-[11.5px] font-semibold text-white disabled:opacity-60"
            >
              {testing ? "Running tests…" : "Run a test"}
            </button>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Structure checks read the files. Running tests load the page and watch its scripts.
            </p>
            {!checks && <Empty text="Run a test to check files, links and page structure." />}
            {checks?.map((check, index) => (
              <div
                key={`${check.message}-${index}`}
                className={cn(
                  "flex items-start gap-2 rounded-xl border p-2.5",
                  check.severity === "error"
                    ? "border-red-200 bg-red-50/60"
                    : check.severity === "warning"
                      ? "border-amber-200 bg-amber-50/60"
                      : "border-emerald-200 bg-emerald-50/60"
                )}
              >
                <span className="mt-0.5 shrink-0">
                  {check.severity === "error" ? (
                    <XCircle size={13} className="text-red-600" />
                  ) : check.severity === "warning" ? (
                    <AlertTriangle size={13} className="text-amber-600" />
                  ) : (
                    <CheckCircle2 size={13} className="text-emerald-600" />
                  )}
                </span>
                <div>
                  <p className="text-[11.5px] font-semibold text-foreground">{check.message}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{check.detail}</p>
                  {check.kind ? (
                    <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground/70">
                      {check.kind === "runtime" ? "Runtime test" : "Structure check"}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="truncate text-[11px] font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function Empty({ text }) {
  return <p className="rounded-xl border border-dashed border-border p-3 text-[11.5px] leading-relaxed text-muted-foreground">{text}</p>;
}