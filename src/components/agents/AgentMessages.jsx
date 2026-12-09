import { useEffect, useRef } from "react";
import { BarChart3, PenLine, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = { search: Search, pen: PenLine, chart: BarChart3 };

export default function AgentMessages({ agent, messages = [], pending, onStarter }) {
  const bottomRef = useRef(null);
  const Icon = ICONS[agent.icon] ?? Search;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        {messages.length === 0 && !pending && (
          <div className="py-6 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-brand-gradient text-white">
              <Icon size={18} />
            </span>
            <h2 className="mt-3 font-heading text-[17px] font-extrabold tracking-tight text-foreground">{agent.name}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">{agent.tagline}</p>
            <div className="mx-auto mt-4 grid max-w-md gap-1.5">
              {agent.starters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => onStarter(starter)}
                  className="rounded-xl border border-border bg-white px-3 py-2 text-left text-[11.5px] font-medium text-foreground/80 transition-all hover:-translate-y-0.5 hover:shadow-soft"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={cn("flex gap-2.5", message.role === "user" ? "justify-end" : "justify-start")}>
            {message.role === "assistant" && (
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-gradient text-white">
                <Icon size={13} />
              </span>
            )}
            <div
              className={cn(
                "min-w-0 max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                message.role === "user"
                  ? "bg-foreground text-white"
                  : "border border-border bg-white text-foreground shadow-soft"
              )}
            >
              <p className="whitespace-pre-wrap">{message.content}</p>
            </div>
          </div>
        ))}

        {pending && (
          <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-gradient text-white">
              <Icon size={13} />
            </span>
            <span className="flex items-center gap-1 rounded-2xl border border-border bg-white px-3 py-2.5 shadow-soft">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-muted-foreground/60"
                  style={{ animationDelay: `${dot * 0.18}s` }}
                />
              ))}
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}