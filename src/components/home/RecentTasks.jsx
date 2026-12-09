import { Link } from "@tanstack/react-router";
import { ArrowUpRight, MessageSquare } from "lucide-react";

export default function RecentTasks({ items = [], sample = false }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          Recent tasks
          {sample && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-semibold tracking-normal text-muted-foreground/80">
              preview data
            </span>
          )}
        </h2>
        <Link
          to="/assistant"
          className="flex items-center gap-1 text-[12px] font-semibold text-primary transition-opacity hover:opacity-70"
        >
          Open assistant <ArrowUpRight size={12} />
        </Link>
      </div>

      {items.length === 0 ? (
        <Link
          to="/assistant"
          className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-border bg-white/60 p-5 transition-colors hover:border-primary/30 hover:bg-white"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-primary">
            <MessageSquare size={15} />
          </span>
          <span className="text-[13px] font-semibold text-foreground">Nothing delegated yet</span>
          <span className="text-[11.5px] leading-relaxed text-muted-foreground">
            Give the assistant a goal. It plans the work, runs it step by step and reports back with the result.
          </span>
        </Link>
      ) : (
        <ul className="space-y-2">
          {items.map((task) => (
            <li key={task.id}>
              <Link
                to="/assistant"
                search={{ thread: task.id }}
                className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                  <MessageSquare size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-foreground">{task.title}</span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{task.when}</span>
                </span>
                <ArrowUpRight
                  size={14}
                  className="shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}