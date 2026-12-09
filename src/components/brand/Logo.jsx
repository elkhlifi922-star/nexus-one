import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const DIMS = {
  sm: "h-8 w-8 rounded-[10px]",
  md: "h-9 w-9 rounded-[11px]",
  lg: "h-11 w-11 rounded-[14px]",
};

export function Logo({ size = "md", showWordmark = true, className }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "relative grid shrink-0 place-items-center bg-brand-gradient shadow-[0_6px_18px_-8px_rgba(57,120,246,0.75)]",
          DIMS[size] ?? DIMS.md
        )}
      >
        <span className="absolute inset-[3px] rounded-[8px] ring-1 ring-inset ring-white/25" aria-hidden="true" />
        <Sparkles size={size === "sm" ? 15 : 17} strokeWidth={2.2} className="relative text-white" />
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="font-heading text-[15px] font-extrabold tracking-tight text-foreground">NEXUS</span>
        <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted-foreground">ONE</span>
      </span>
    </span>
  );
}