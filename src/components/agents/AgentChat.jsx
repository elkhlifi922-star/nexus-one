import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Plus } from "lucide-react";
import AgentComposer from "@/components/agents/AgentComposer";
import AgentMessages from "@/components/agents/AgentMessages";
import AgentProjectPicker from "@/components/agents/AgentProjectPicker";
import { askAgent, startAgentThread } from "@/lib/agent-fns";

export default function AgentChat({ agent, projects = [], initialThreadId, initialMessages = [] }) {
  const [threadId, setThreadId] = useState(initialThreadId ?? null);
  const [messages, setMessages] = useState(initialMessages);
  const [projectId, setProjectId] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const start = useServerFn(startAgentThread);
  const ask = useServerFn(askAgent);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    setDraft("");
    setMessages((current) => [...current, { id: `local-${current.length}-${Date.now()}`, role: "user", content: text }]);

    try {
      let id = threadId;
      if (!id) {
        const thread = await start({ data: { agent: agent.key, projectId: projectId || undefined } });
        id = thread.id;
        setThreadId(id);
      }
      const result = await ask({ data: { threadId: id, text } });
      setMessages((current) => [...current, result.message]);
    } catch (failure) {
      setError(failure?.message || "The agent could not answer. Try again.");
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setThreadId(null);
    setMessages([]);
    setProjectId("");
    setDraft("");
    setError("");
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:h-screen">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/agents"
            aria-label="Back to agents"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-white text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={15} />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-bold text-foreground">{agent.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{agent.tagline}</p>
          </div>
        </div>
        {threadId && (
          <button
            type="button"
            onClick={reset}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <Plus size={12} /> New
          </button>
        )}
      </header>

      {!threadId && <AgentProjectPicker projects={projects} value={projectId} onChange={setProjectId} />}

      <AgentMessages agent={agent} messages={messages} pending={sending} onStarter={setDraft} />

      {error && <p className="px-4 pb-1 text-center text-[11px] font-medium text-destructive sm:px-6">{error}</p>}

      <AgentComposer value={draft} onChange={setDraft} onSend={send} sending={sending} agentName={agent.name} />
    </div>
  );
}