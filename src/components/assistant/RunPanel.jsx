import { useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Activity, AlertTriangle, CheckCircle2, FileCode2, FolderOpen, ListChecks, Play, ShieldCheck } from "lucide-react";
import MiniVirtualComputer from "@/components/computer/MiniVirtualComputer";
import RunTimeline from "@/components/assistant/RunTimeline";
import PlanBoard from "@/components/assistant/PlanBoard";
import { cn } from "@/lib/utils";

const STATUS = {
  queued: { label: "Queued", className: "border-border bg-muted text-muted-foreground" },
  claimed: { label: "Starting", className: "border-blue-200 bg-blue-50 text-blue-700" },
  running: { label: "Running", className: "border-blue-200 bg-blue-50 text-blue-700" },
  verifying: { label: "Verifying", className: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  waiting: { label: "Waiting", className: "border-amber-200 bg-amber-50 text-amber-700" },
  completed: { label: "Completed", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  interrupted: { label: "Interrupted", className: "border-amber-200 bg-amber-50 text-amber-700" },
  failed: { label: "Failed", className: "border-red-200 bg-red-50 text-red-700" },
  stopped: { label: "Stopped", className: "border-border bg-muted text-muted-foreground" },
  cancelled: { label: "Cancelled", className: "border-border bg-muted text-muted-foreground" },
};

export default function RunPanel({ run, steps = [], events = [], tasks = [], intent = null, onContinue }) {
  const [tab, setTab] = useState("plan");
  const status = STATUS[run?.status];
  const plan = run?.steps?.length ? run.steps : steps;
  const applied = run?.applied_files ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col bg-background/40">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Run</p>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide",
            status ? status.className : "border-border bg-white text-muted-foreground"
          )}
        >
          {status?.label ?? "No run yet"}
        </span>
      </div>

      <PanelGroup direction="vertical" autoSaveId="nexus-run-panel" className="min-h-0 flex-1">
        <Panel defaultSize={48} minSize={26} className="min-h-0">
          <div className="h-full p-2">
            <MiniVirtualComputer className="h-full" />
          </div>
        </Panel>

        <PanelResizeHandle className="h-1.5 bg-border/70 transition-colors hover:bg-primary/40" />

        <Panel defaultSize={52} minSize={22} className="min-h-0">
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex border-b border-border bg-white/60">
              <TabButton active={tab === "plan"} onClick={() => setTab("plan")} icon={ListChecks} label="Plan" />
              <TabButton
                active={tab === "live"}
                onClick={() => setTab("live")}
                icon={Activity}
                label={events.length ? `Live (${events.length})` : "Live"}
              />
              <TabButton
                active={tab === "files"}
                onClick={() => setTab("files")}
                icon={FolderOpen}
                label={applied.length ? `Files (${applied.length})` : "Files"}
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
              {tab === "plan" ? (
                <Plan run={run} steps={plan} tasks={tasks} intent={intent} onContinue={onContinue} />
              ) : tab === "live" ? (
                <RunTimeline events={events} status={run?.status} />
              ) : (
                <Files files={applied} />
              )}
            </div>
          </div>
        </Panel>
      </PanelGroup>
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-1.5 text-[11px] font-semibold transition-colors",
        active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
      )}
    >
      <Icon size={12} /> {label}
    </button>
  );
}

function Plan({ run, steps, tasks = [], intent = null, onContinue }) {
  const resumable = Boolean(run) && ["interrupted", "stopped", "failed", "cancelled"].includes(run.status);
  const retrying = run?.status === "failed" || run?.status === "cancelled";

  return (
    <div className="space-y-1.5">
      {tasks.length ? <PlanBoard tasks={tasks} intent={intent} /> : null}

      {run?.goal ? (
        <div className="rounded-xl border border-border bg-white p-2">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Goal</p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-foreground/80">{run.goal}</p>
        </div>
      ) : null}

      {!steps.length && !tasks.length && (
        <div className="rounded-xl border border-dashed border-border p-3">
          <p className="text-[11.5px] font-semibold text-foreground">No plan yet</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Ask the assistant for something and its step-by-step plan appears here, saved with the task.
          </p>
        </div>
      )}

      {!tasks.length && steps.map((step, index) => (
        <div key={`${step.title}-${index}`} className="flex gap-2 rounded-xl border border-border bg-white p-2">
          <span
            className={cn(
              "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold",
              step.state === "done" ? "bg-emerald-50 text-emerald-700" : "bg-brand-soft text-primary"
            )}
          >
            {step.state === "done" ? <CheckCircle2 size={11} /> : index + 1}
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold leading-snug text-foreground">{step.title}</p>
            {step.detail ? (
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">{step.detail}</p>
            ) : null}
          </div>
        </div>
      ))}

      {run?.checkpoint_id ? (
        <p className="flex items-center gap-1.5 pt-0.5 text-[10px] text-muted-foreground">
          <ShieldCheck size={10} /> Checkpoint saved before the edits
        </p>
      ) : null}

      {run?.provider ? (
        <p className="text-[10px] text-muted-foreground/80">
          {run.provider} · {run.model}
        </p>
      ) : null}

      {run?.status === "failed" && run.summary ? (
        <p className="flex items-start gap-1.5 rounded-xl border border-red-200 bg-red-50/70 p-2 text-[10.5px] leading-relaxed text-red-700">
          <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {run.summary}
        </p>
      ) : null}

      {resumable && onContinue ? (
        <button
          type="button"
          onClick={() => onContinue(run)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-gradient px-2 py-1.5 text-[11px] font-semibold text-white"
        >
          <Play size={11} /> {retrying ? "Retry this task" : "Continue this task"}
        </button>
      ) : null}
    </div>
  );
}

function Files({ files }) {
  if (!files.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-3">
        <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-foreground">
          <FileCode2 size={12} className="text-muted-foreground" /> No files written
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Attach a project to the conversation and ask for a change. Files the assistant writes are listed here.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-1.5">
      {files.map((file) => (
        <li
          key={file.path}
          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white p-2"
        >
          <span className="truncate font-mono text-[11px] text-foreground">{file.path}</span>
          <span className="shrink-0 text-[9.5px] font-bold uppercase tracking-wide text-emerald-700">{file.action}</span>
        </li>
      ))}
    </ul>
  );
}