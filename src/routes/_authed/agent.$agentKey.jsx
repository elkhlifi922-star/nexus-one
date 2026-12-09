import { createFileRoute, notFound } from "@tanstack/react-router";
import AgentChat from "@/components/agents/AgentChat";
import { getAgent } from "@/lib/agents";
import { agentMessages, agentProjects } from "@/lib/agent-fns";

export const Route = createFileRoute("/_authed/agent/$agentKey")({
  ssr: false,
  validateSearch: (search) => ({ thread: typeof search.thread === "string" ? search.thread : undefined }),
  loaderDeps: ({ search }) => ({ thread: search.thread }),
  loader: async ({ params, deps }) => {
    const agent = getAgent(params.agentKey);
    if (!agent) throw notFound();
    const [projects, messages] = await Promise.all([
      agentProjects(),
      deps.thread ? agentMessages({ data: { threadId: deps.thread } }) : [],
    ]);
    return { agent, projects, messages };
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.agent?.name ?? "Agent"} — NEXUS ONE` }] }),
  component: AgentPage,
});

function AgentPage() {
  const { agent, projects, messages } = Route.useLoaderData();
  const { thread } = Route.useSearch();
  return <AgentChat agent={agent} projects={projects} initialThreadId={thread} initialMessages={messages} />;
}