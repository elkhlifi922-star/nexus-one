import { Link } from "@tanstack/react-router";
import {
  Globe,
  Layers,
  Telescope,
  FileSearch,
  ListChecks,
  Monitor,
  ArrowUpRight,
} from "lucide-react";

const SHORTCUTS = [
  {
    label: "Build a Website",
    hint: "A landing page, shop, or booking site",
    icon: Globe,
    to: "/creator",
    search: { type: "website" },
  },
  {
    label: "Create an Application",
    hint: "Client portals and business tools",
    icon: Layers,
    to: "/creator",
    search: { type: "webapp" },
  },
  {
    label: "Research Something",
    hint: "Market, competitors, customers",
    icon: Telescope,
    to: "/assistant",
    search: { prompt: "Research " },
  },
  {
    label: "Analyze Files",
    hint: "Reports, contracts, spreadsheets",
    icon: FileSearch,
    to: "/assistant",
    search: { prompt: "Analyze these files for my business: " },
  },
  {
    label: "Start a Task",
    hint: "Hand over a goal end to end",
    icon: ListChecks,
    to: "/assistant",
    search: { prompt: "Start a task: " },
  },
  {
    label: "Open Virtual Computer",
    hint: "A desktop your AI can operate",
    icon: Monitor,
    to: "/virtual-computer",
  },
];

export default function ShortcutGrid() {
  return (
    <div className="mt-9 grid w-full max-w-3xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2 lg:grid-cols-3">
      {SHORTCUTS.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.label}
            to={item.to}
            search={item.search}
            className="group flex items-center gap-3 rounded-2xl border border-border bg-white/70 p-3 backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:bg-white hover:shadow-soft"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-primary">
              <Icon size={16} strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-foreground">{item.label}</span>
              <span className="block text-[11.5px] leading-snug text-muted-foreground">{item.hint}</span>
            </span>
            <ArrowUpRight
              size={14}
              className="shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary"
            />
          </Link>
        );
      })}
    </div>
  );
}