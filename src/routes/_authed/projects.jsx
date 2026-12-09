import { createFileRoute } from "@tanstack/react-router";
import ProjectsGrid from "@/components/projects/ProjectsGrid";
import { NewProjectButton } from "@/components/home/RecentProjects";

export const Route = createFileRoute("/_authed/projects")({
  head: () => ({ meta: [{ title: "My Projects — NEXUS ONE" }] }),
  component: ProjectsPage,
});

function ProjectsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground">My Projects</h1>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">
            Every site and app you have started, with its files and history.
          </p>
        </div>
        <NewProjectButton />
      </div>

      <div className="mt-6">
        <ProjectsGrid />
      </div>
    </div>
  );
}