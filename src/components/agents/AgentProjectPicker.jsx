import { FolderKanban } from "lucide-react";

export default function AgentProjectPicker({ projects = [], value, onChange }) {
  if (!projects.length) return null;

  return (
    <div className="flex items-center gap-2 border-b border-border bg-white/60 px-4 py-2 sm:px-6">
      <FolderKanban size={13} className="shrink-0 text-muted-foreground" />
      <label htmlFor="agent-project" className="shrink-0 text-[11px] font-semibold text-muted-foreground">
        Working on
      </label>
      <select
        id="agent-project"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 rounded-lg border border-border bg-white px-2 py-1 text-[11.5px] font-medium text-foreground outline-none focus:border-primary/40"
      >
        <option value="">No project</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </div>
  );
}