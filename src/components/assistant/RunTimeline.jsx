import { AlertTriangle, CheckCircle2, Circle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE = {
  completed: "text-emerald-600",
  failed: "text-red-600",
  cancelled: "text-muted-foreground",
  retry: "text-amber-600",
  waiting: "text-amber-600",
  verify: "text-primary",
  edit: "text-primary",
};

export default function RunTimeline({ events = [], status }) {
  if (!events.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-3">
        <p className="text-[11.5px] font-semibold text-foreground">Nothing has happened yet</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Every step the worker takes is listed here the moment it happens.
        </p>
      </div>
    );
  }

  const last = events[events.length - 1];
  const running = ["queued", "claimed", "running", "verifying", "waiting"].includes(status);

  return (
    <ol className="space-y-1">
      {events.map((event) => {
        const isLast = event.id === last?.id;
        const Icon = event.type === "failed" ? AlertTriangle : isLast && running ? Loader2 : Circle;
        return (
          <li key={event.id} className="flex gap-2 rounded-lg px-1 py-1">
            <span className={cn("mt-0.5 shrink-0", TONE[event.type] ?? "text-muted-foreground")}>
              {event.type === "completed" ? (
                <CheckCircle2 size={11} />
              ) : (
                <Icon size={11} className={isLast && running ? "animate-spin" : undefined} />
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold leading-snug text-foreground">{event.message}</span>
              {event.detail ? (
                <span className="mt-0.5 block whitespace-pre-wrap break-words font-mono text-[10px] leading-relaxed text-muted-foreground">
                  {event.detail}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}