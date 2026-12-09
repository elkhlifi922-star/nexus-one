import { MOUNT_NODE_ID } from "@/lib/computer-protocol";
import { cn } from "@/lib/utils";

/**
 * The display surface of the virtual computer. The mount node below is where a
 * noVNC RFB client (or the engine's own renderer) attaches; with no engine the
 * surface reports that clearly. Never a still image or a looping video.
 */
export default function ComputerScreen({ status, reason, onConnect, mountNode, desktop, vncUrl, className }) {
  const connected = status === "connected";

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-[#0E1424]", className)}>
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-[0.08]" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl"
      />

      <div
        id={MOUNT_NODE_ID}
        ref={mountNode}
        data-engine="virtual-computer"
        className="absolute inset-0"
      />

      {/* The engine's noVNC client renders the real desktop here, on top of the mount node. */}
      {connected && vncUrl ? (
        <iframe
          title="Virtual computer display"
          src={vncUrl}
          className="absolute inset-0 h-full w-full border-0"
          allow="clipboard-read; clipboard-write"
        />
      ) : null}

      {!connected && (
        <div className="relative flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
          <div className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-white/5 text-white/60">
            {status === "connecting" ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white/80" />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="2.5" y="4" width="19" height="12.5" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
                <path d="M8.5 20.5h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M12 16.5v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            )}
          </div>
          <p className="text-[12.5px] font-semibold text-white/90">
            {status === "checking"
              ? "Checking the virtual computer"
              : status === "connecting"
                ? "Connecting to the virtual computer"
                : "Virtual Computer Offline"}
          </p>
          <p className="max-w-[300px] text-[11px] leading-relaxed text-white/45">
            {reason ||
              "No engine is attached yet. The live Linux desktop, Chromium, terminal and file manager stream into this window once it is."}
          </p>
          {onRetryAvailable(status) && (
            <button
              type="button"
              onClick={onConnect}
              className="mt-1 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-white/80 transition-colors hover:bg-white/10"
            >
              Retry connection
            </button>
          )}
        </div>
      )}

      {connected && (
        <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white/80 backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {desktop ? `Live desktop · ${desktop}` : "Live desktop"}
        </div>
      )}
    </div>
  );
}

function onRetryAvailable(status) {
  return status === "offline" || status === "idle" || status === "checking";
}