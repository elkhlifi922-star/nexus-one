import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Maximize2, Power, RefreshCw, Hand, ArrowUpRight } from "lucide-react";
import ComputerScreen from "@/components/computer/ComputerScreen";
import ComputerStatusPill from "@/components/computer/ComputerStatusPill";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useVirtualComputer } from "@/lib/virtualComputer";
import { cn } from "@/lib/utils";

function IconButton({ label, onClick, children, disabled, tone = "default" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors",
        disabled ? "cursor-not-allowed opacity-40" : "hover:bg-muted hover:text-foreground",
        tone === "danger" && !disabled && "hover:bg-red-50 hover:text-red-600"
      )}
    >
      {children}
    </button>
  );
}

export default function MiniVirtualComputer({ className }) {
  const vc = useVirtualComputer();
  const [expanded, setExpanded] = useState(false);

  const screen = (
    <ComputerScreen
      status={vc.status}
      reason={vc.reason}
      onConnect={vc.connect}
      mountNode={vc.mountNode}
      desktop={vc.desktop}
    />
  );

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-soft", className)}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-soft text-primary">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2.5" y="4" width="19" height="12.5" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
              <path d="M8.5 20.5h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
          <span className="truncate text-[12px] font-semibold text-foreground">Virtual Computer</span>
          <ComputerStatusPill status={vc.status} />
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton label="Restart computer" onClick={vc.restart} disabled={!vc.isConnected}>
            <RefreshCw size={13} />
          </IconButton>
          <IconButton label="Stop computer" onClick={vc.stop} disabled={!vc.isConnected} tone="danger">
            <Power size={13} />
          </IconButton>
          <IconButton label="Expand" onClick={() => setExpanded(true)}>
            <Maximize2 size={13} />
          </IconButton>
          <Link
            to="/virtual-computer"
            title="Open full page"
            aria-label="Open full page"
            className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </header>

      <div className="relative min-h-[150px] flex-1">{screen}</div>

      <footer className="flex items-center justify-between gap-2 border-t border-border bg-white px-3 py-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium text-muted-foreground">
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", vc.isConnected ? "bg-emerald-500" : "bg-muted-foreground/40")}
          />
          <span className="truncate">{vc.isConnected ? "Engine connected" : "Engine not connected"}</span>
        </span>
        <button
          type="button"
          disabled={!vc.isConnected}
          onClick={() => vc.setControl(!vc.control)}
          title={vc.isConnected ? "Take the mouse and keyboard" : "Available once the engine is connected"}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-colors",
            vc.isConnected
              ? "border-primary/25 bg-accent text-primary hover:bg-primary/10"
              : "cursor-not-allowed border-border bg-muted text-muted-foreground/60"
          )}
        >
          <Hand size={11} /> {vc.control ? "Return control" : "Take control"}
        </button>
      </footer>

      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="max-w-5xl overflow-hidden p-0">
          <DialogTitle className="sr-only">Virtual computer</DialogTitle>
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-[13px] font-semibold text-foreground">Virtual Computer</span>
            <ComputerStatusPill status={vc.status} />
          </div>
          <div className="h-[68vh] min-h-[320px]">{screen}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}