import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Globe, Layers, Plus } from "lucide-react";

const TYPE_ICON = { website: Globe, webapp: Layers };

export default function RecentProjects({ items = [], sample = false }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          Recent projects
          {sample && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-semibold tracking-normal text-muted-foreground/80">
              preview data
            </span>
          )}
        </h2>
        <Link
          to="/projects"
          className="flex items-center gap-1 text-[12px] font-semibold text-primary transition-opacity hover:opacity-70"
        >
          View all <ArrowUpRight size={12} />
        </Link>
      </div>

      {items.length === 0 ? (
        <Link
          to="/creator"
          className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-border bg-white/60 p-5 transition-colors hover:border-primary/30 hover:bg-white"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-primary">
            <Plus size={16} />
          </span>
          <span className="text-[13.5px] font-semibold text-foreground">Start your first project</span>
          <span className="text-[12px] leading-relaxed text-muted-foreground">
            Describe your business in a sentence and NEXUS ONE builds the first version for you.
          </span>
        </Link>
      ) : (
        <ul className="space-y-2">
          {items.map((project) => {
            const Icon = TYPE_ICON[project.type] ?? Globe;
            return (
              <li key={project.id}>
                <Link
                  to="/creator"
                  search={{ project: project.id }}
                  className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-primary">
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-foreground">{project.name}</span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">
                      {project.type === "webapp" ? "Web app" : "Website"} · {project.updated}
                    </span>
                  </span>
                  <ArrowUpRight
                    size={14}
                    className="shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function NewProjectButton() {
  return (
    <Link
      to="/creator"
      className="inline-flex items-center gap-1.5 rounded-full bg-brand-gradient px-3.5 py-2 text-[12.5px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(57,120,246,0.9)] transition-transform hover:scale-[1.03]"
    >
      <Plus size={14} /> New project
    </Link>
  );
}