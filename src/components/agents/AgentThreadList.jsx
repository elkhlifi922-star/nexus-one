import { Link } from "@tanstack/react-router";
import { MessageSquare } from "lucide-react";
import { getAgent } from "@/lib/agents";

export default function AgentThreadList({ threads = [] }) {
  if (!threads.length) return null;

  return (
    <div className="mt-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground/70">Recent conversations</p>
      <ul className="mt-2 space-y-1.5">
        {threads.map((thread) => {
          const agent = getAgent(thread.agent);
          return (
            <li key={thread.id}>
              <Link
                to="/agent/$agentKey"
                params={{ agentKey: thread.agent }}
                search={{ thread: thread.id }}
                className="flex items-center gap-3 rounded-xl border border-border bg-white px-3.5 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-soft"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-primary">
                  <MessageSquare size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-foreground">
                    {thread.title || agent?.name || "Conversation"}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {thread.last_message || "No messages yet"}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-muted-foreground/70">
                  {agent?.name ?? ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}