import { Eye, Monitor, Tablet, Smartphone, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

const DEVICES = [
  { id: "desktop", icon: Monitor, label: "Desktop" },
  { id: "tablet", icon: Tablet, label: "Tablet" },
  { id: "mobile", icon: Smartphone, label: "Mobile" },
];

const WIDTHS = { desktop: "100%", tablet: "820px", mobile: "390px" };

export default function PreviewPane({ document, device, onDeviceChange, onReload }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-white/60 px-3 py-1.5">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <Eye size={12} /> Live preview
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReload}
            aria-label="Refresh preview"
            className="grid h-6 w-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <RefreshCw size={12} />
          </button>
          <div className="flex rounded-lg bg-muted p-0.5">
            {DEVICES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onDeviceChange(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  aria-pressed={device === item.id}
                  className={cn(
                    "grid h-6 w-7 place-items-center rounded-md transition-all duration-200",
                    device === item.id ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon size={12} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto bg-[#EDF0F7] p-3">
        <div
          className="mx-auto h-full min-h-[380px] overflow-hidden rounded-xl border border-border bg-white shadow-soft transition-[width] duration-300 ease-out"
          style={{ width: WIDTHS[device] ?? "100%", maxWidth: "100%" }}
        >
          <iframe
            title="Project preview"
            srcDoc={document}
            sandbox="allow-scripts allow-forms allow-popups allow-modals"
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}