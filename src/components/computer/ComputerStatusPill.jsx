import { cn } from "@/lib/utils";

const STATES = {
  checking: { label: "Checking", className: "border-border bg-muted text-muted-foreground" },
  idle: { label: "Standby", cls: "border-border bg-muted text-muted-foreground" },
  connecting: { label: "Connecting", cls: "border-amber-200 bg-amber-50 text-amber-600" },
  connected: { label: "Live", cls: "border-emerald-200 bg-emerald-50 text-emerald-600" },
  offline: { label: "Offline", cls: "border-border bg-muted text-muted-foreground" },
};

export default function ComputerStatusPill({ status, className }) {
  const state = STATES[status] ?? STATES.offline;
  const live = status === "connected";
  const busy = status === "connecting";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em]",
        state.cls,
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "connected" && "bg-emerald-500 animate-pulse-soft",
          status === "connecting" && "bg-amber-400 animate-pulse-soft",
          status === "checking" && "bg-muted-foreground/50",
          status === "offline" && "bg-muted-foreground/50"
        )}
        aria-hidden="true"
      />
      {state.label}
    </span>
  );
}