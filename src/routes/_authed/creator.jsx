import { createFileRoute } from "@tanstack/react-router";
import CreatorStart from "@/components/creator/CreatorStart";
import CreatorWorkspace from "@/components/creator/CreatorWorkspace";

export const Route = createFileRoute("/_authed/creator")({
  validateSearch: (search) => ({
    prompt: typeof search.prompt === "string" ? search.prompt : undefined,
    type: search.type === "webapp" || search.type === "website" ? search.type : undefined,
    project: typeof search.project === "string" ? search.project : undefined,
  }),
  head: () => ({ meta: [{ title: "AI Creator — NEXUS ONE" }] }),
  component: CreatorPage,
});

function CreatorPage() {
  const { prompt, type, project } = Route.useSearch();

  if (project) return <CreatorWorkspace projectId={project} />;

  return <CreatorStart initialPrompt={prompt ?? ""} initialType={type ?? "website"} />;
}