import { createFileRoute } from "@tanstack/react-router";
import { Power, RefreshCw, Hand, Maximize2 } from "lucide-react";
import ComputerScreen from "@/components/computer/ComputerScreen";
import ComputerConsole from "@/components/computer/ComputerConsole";
import ComputerStatusPill from "@/components/computer/ComputerStatusPill";
import { useVirtualComputer } from "@/lib/virtualComputer";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/virtual-computer")({
  head: () => ({ meta: [{ title: "Virtual Computer — NEXUS ONE" }] }),
  component: VirtualComputerPage,
});

const FACTS = [
  { label: "Desktop", value: "Linux desktop streamed over WebSocket" },
  { label: "Applications", value: "Chromium, Terminal, File manager" },
  { label: "Input", value: "AI drives it, you take over at any time" },
];

function VirtualComputerPage() {
  const vc = useVirtualComputer();

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Virtual Computer</p>
          <h1 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            A real computer your AI can operate
          </h1>
          <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed text-muted-foreground">
            Watch the assistant work inside a live Linux desktop, then take the mouse and keyboard whenever you want.
          </p>
        </div>
        <ComputerStatusPill status={vc.status} className="mt-1" />
      </div>

      <div className="mt-6 overflow-hidden rounded-3xl border border-border bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full bg-brand-gradient" aria-hidden="true" />
            nexus-desktop
          </div>
          <div className="flex items-center gap-1">
            <ToolButton label="Restart" onClick={vc.restart} disabled={!vc.isConnected}>
              <RefreshCw size={14} />
            </ToolButton>
            <ToolButton label="Stop" onClick={vc.stop} disabled={!vc.isConnected}>
              <Power size={14} />
            </ToolButton>
            <ToolButton label="Connect" onClick={vc.connect} disabled={vc.status === "connecting"}>
              <Maximize2 size={14} />
            </ToolButton>
            <button
              type="button"
              disabled={!vc.isConnected}
              onClick={() => vc.setControl(!vc.control)}
              className={cn(
                "ml-1 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors",
                vc.isConnected
                  ? "border-primary/25 bg-accent text-primary hover:bg-primary/10"
                  : "cursor-not-allowed border-border bg-muted text-muted-foreground/60"
              )}
            >
              <Hand size={12} /> {vc.control ? "Return control to AI" : "Take control"}
            </button>
          </div>
        </div>

        <div className="h-[52vh] min-h-[300px] sm:h-[58vh]">
          <ComputerScreen
            status={vc.status}
            reason={vc.reason}
            onConnect={vc.connect}
            mountNode={vc.mountNode}
            desktop={vc.desktop}
            vncUrl={vc.vncUrl}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <p className="text-[11.5px] text-muted-foreground">
            {vc.isConnected ? "The desktop is streaming live from the engine." : vc.reason || "Waiting for the engine."}
          </p>
          <span className="text-[11px] font-medium text-muted-foreground">
            Execution: {vc.isConnected ? (vc.control ? "you have control" : "assistant ready") : "idle"}
          </span>
        </div>
      </div>

      <ComputerConsole connected={vc.hasControl} />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {FACTS.map((fact) => (
          <div key={fact.label} className="rounded-2xl border border-border bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{fact.label}</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground">{fact.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ToolButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors",
        disabled ? "cursor-not-allowed opacity-40" : "hover:bg-muted hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}