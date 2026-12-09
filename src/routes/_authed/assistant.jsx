import { createFileRoute } from "@tanstack/react-router";
import AssistantWorkspace from "@/components/assistant/AssistantWorkspace";

export const Route = createFileRoute("/_authed/assistant")({
  validateSearch: (search) => ({
    prompt: typeof search.prompt === "string" ? search.prompt : undefined,
    thread: typeof search.thread === "string" ? search.thread : undefined,
    project: typeof search.project === "string" ? search.project : undefined,
  }),
  head: () => ({ meta: [{ title: "AI Assistant — NEXUS ONE" }] }),
  component: AssistantPage,
});

function AssistantPage() {
  const { prompt, thread, project } = Route.useSearch();
  return <AssistantWorkspace initialPrompt={prompt ?? ""} initialThreadId={thread} projectId={project} />;
}