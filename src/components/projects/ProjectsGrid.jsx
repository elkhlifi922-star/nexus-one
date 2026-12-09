import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Globe, Layers, Plus, Trash2, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function ProjectsGrid() {
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(null);
  const [name, setName] = useState("");

  const query = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const page = await base44.entities.Project.list({ sort: "-created_date", limit: 100 });
      return page.items ?? [];
    },
  });

  const projects = query.data ?? [];

  const rename = async () => {
    if (!renaming || !name.trim()) return;
    try {
      await base44.entities.Project.update(renaming.id, { name: name.trim() });
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.invalidateQueries({ queryKey: ["project", renaming.id] });
      setRenaming(null);
      toast.success("Project renamed");
    } catch {
      toast.error("The project could not be renamed.");
    }
  };

  const remove = async (project) => {
    if (!window.confirm(`Delete "${project.name}" and all of its files?`)) return;
    try {
      await base44.entities.ProjectFile.deleteMany({ project_id: project.id });
      await base44.entities.ProjectActivity.deleteMany({ project_id: project.id });
      await base44.entities.Project.delete(project.id);
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Project deleted");
    } catch {
      toast.error("The project could not be deleted.");
    }
  };

  if (query.isLoading) {
    return (
      <div className="grid h-40 place-items-center">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    );
  }

  if (!projects.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-white/60 p-8 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-brand-soft text-primary">
          <Plus size={18} />
        </span>
        <p className="mt-4 text-[14px] font-semibold text-foreground">No projects yet</p>
        <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted-foreground">
          Describe your business and the first version of your site or app is set up for you.
        </p>
        <Link
          to="/creator"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-gradient px-3.5 py-2 text-[12.5px] font-semibold text-white"
        >
          <Plus size={13} /> Start a project
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => {
          const Icon = project.type === "webapp" ? Layers : Globe;
          return (
            <div
              key={project.id}
              className="flex flex-col rounded-2xl border border-border bg-white p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-primary">
                  <Icon size={15} />
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRenaming(project);
                      setName(project.name);
                    }}
                    className="rounded-lg px-2 py-1 text-[10.5px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(project)}
                    aria-label={`Delete ${project.name}`}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              <Link to="/creator" search={{ project: project.id }} className="mt-3 block flex-1">
                <p className="truncate text-[14px] font-semibold text-foreground">{project.name}</p>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted-foreground">
                  {project.description || "No description"}
                </p>
              </Link>

              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                <span className="text-[10.5px] text-muted-foreground">{formatDate(project.created_date)}</span>
                <Link
                  to="/creator"
                  search={{ project: project.id }}
                  className="flex items-center gap-1 text-[11.5px] font-semibold text-primary hover:opacity-70"
                >
                  Open <ArrowUpRight size={11} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="max-w-sm">
          <DialogTitle className="text-[14px] font-bold text-foreground">Rename project</DialogTitle>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-3 w-full rounded-xl border border-input bg-white px-3 py-2 text-[13px] outline-none focus:border-primary"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenaming(null)}
              className="rounded-xl border border-border px-3 py-1.5 text-[12px] font-semibold text-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={rename}
              disabled={!name.trim()}
              className="rounded-xl bg-brand-gradient px-3.5 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}