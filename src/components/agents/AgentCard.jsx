import { Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, PenLine, Search } from "lucide-react";

const ICONS = { search: Search, pen: PenLine, chart: BarChart3 };

export default function AgentCard({ agent }) {
  const Icon = ICONS[agent.icon] ?? Search;

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-white p-5 shadow-soft">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-primary">
        <Icon size={18} />
      </span>
      <p className="mt-3 text-[14px] font-bold text-foreground">{agent.name}</p>
      <p className="mt-1 flex-1 text-[12px] leading-relaxed text-muted-foreground">{agent.tagline}</p>
      <Link
        to="/agent/$agentKey"
        params={{ agentKey: agent.key }}
        className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-3.5 py-2 text-[12px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(57,120,246,0.9)] transition-transform hover:scale-[1.02]"
      >
        Start a conversation <ArrowRight size={13} />
      </Link>
    </div>
  );
}