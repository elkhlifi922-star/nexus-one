import { AlertTriangle, CheckCircle2, Circle, GitBranch, Loader2, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE = {
  pending: "border-border bg-white text-muted-foreground",
  running: "border-blue-200 bg-blue-50 text-blue-700",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-red-200 bg-red-50 text-red-700",
  blocked: "border-amber-200 bg-amber-50 text-amber-700",
  skipped: "border-border bg-muted text-muted-foreground",
};

const ICON = {
  done: CheckCircle2,
  failed: AlertTriangle,
  running: Loader2,
  skipped: SkipForward,
};

/**
 * The plan as the brain stored it: every task, what it waits for, and the state
 * it really has in the database. Nothing here is estimated in the browser.
 */
export default function PlanBoard({ tasks = [], intent = null }) {

  if (!tasks.length) return null;

  const done = tasks.filter((task) => task.status === "done").length;
  const current = tasks.find((task) => task.status === "running");

  return (
    <div className="space-y-1.5">
      <div className="rounded-xl border border-border bg-white p-2">
        <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Understood request</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-foreground/80">{intent?.goal || "—"}</p>
        <p className="mt-1 text-[10px] font-semibold text-muted-foreground">
          {done}/{tasks.length} tasks done{intent?.complexity ? ` · ${intent.complexity}` : ""}
        </p>
        {intent?.requirements?.length ? (
          <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
            {intent.requirements.slice(0, 4).join(" · ")}
          </p>
        ) : null}
        {current ? (
          <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-blue-700">
            <Loader2 size={10} className="animate-spin" /> Now: {current.key} {current.title}
          </p>
        ) : null}
      </div>

      {tasks.map((task, index) => {
        const Icon = ICON[task.status] ?? Circle;
        return (
          <div key={task.id ?? task.key} className="flex gap-2 rounded-xl border border-border bg-white p-2">
            <span
              className={cn(
                "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[9.5px] font-bold",
                TONE[task.status] ?? TONE.pending
              )}
            >
              <Icon size={10} className={task.status === "running" ? "animate-spin" : undefined} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-1.5">
                <span className="font-mono text-[9.5px] font-bold text-muted-foreground">{task.key}</span>
                <span className="text-[11.5px] font-semibold leading-snug text-foreground">{task.title}</span>
              </p>
              {task.depends_on?.length ? (
                <p className="mt-0.5 flex items-center gap-1 text-[9.5px] text-muted-foreground">
                  <GitBranch size={9} /> after {task.depends_on.join(", ")}
                </p>
              ) : null}
              {task.expected && task.status !== "done" ? (
                <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">{task.expected}</p>
              ) : null}
              {task.error ? (
                <p className="mt-1 line-clamp-2 rounded-lg bg-red-50 px-1.5 py-1 text-[10px] leading-relaxed text-red-700">
                  {task.error}
                </p>
              ) : null}
              {task.result && (task.status === "skipped" || task.status === "done") ? (
                <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">{task.result}</p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}