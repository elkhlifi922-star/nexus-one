import { createFileRoute } from "@tanstack/react-router";
import AgentCard from "@/components/agents/AgentCard";
import AgentThreadList from "@/components/agents/AgentThreadList";
import { AGENTS } from "@/lib/agents";
import { agentThreads } from "@/lib/agent-fns";

export const Route = createFileRoute("/_authed/agents")({
  ssr: false,
  head: () => ({ meta: [{ title: "AI Agents — NEXUS ONE" }] }),
  loader: async () => {
    const groups = await Promise.all(AGENTS.map((agent) => agentThreads({ data: { agent: agent.key } })));
    const threads = groups
      .flat()
      .sort((a, b) => String(b.updated_date ?? "").localeCompare(String(a.updated_date ?? "")))
      .slice(0, 8);
    return { threads };
  },
  component: AgentsPage,
});

function AgentsPage() {
  const { threads } = Route.useLoaderData();

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground">AI Agents</h1>
      <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
        Ready-made teammates that read your projects. Pick one and talk to it.
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {AGENTS.map((agent) => (
          <AgentCard key={agent.key} agent={agent} />
        ))}
      </div>

      <AgentThreadList threads={threads} />
    </div>
  );
}