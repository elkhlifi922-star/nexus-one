import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { FolderCode, Monitor, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { cancelRun, enqueueTask, planForRun, retryRun } from "@/lib/execution-fns";
import { listRuns } from "@/lib/project-fns";
import { useRunStream } from "@/lib/execution-stream";
import { useMediaQuery } from "@/lib/useMediaQuery";
import AssistantHeader from "@/components/assistant/AssistantHeader";
import AssistantChat from "@/components/assistant/AssistantChat";
import AssistantComposer from "@/components/assistant/AssistantComposer";
import RunPanel from "@/components/assistant/RunPanel";
import { Sheet, SheetContent } from "@/components/ui/sheet";

export default function AssistantWorkspace({ initialPrompt = "", initialThreadId, projectId }) {
  const queryClient = useQueryClient();
  const wide = useMediaQuery("(min-width: 1280px)");

  const [activeThreadId, setActiveThreadId] = useState(initialThreadId ?? null);
  const [draft, setDraft] = useState(initialPrompt ?? "");
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [liveRunId, setLiveRunId] = useState(null);

  const threadsQuery = useQuery({
    queryKey: ["threads"],
    queryFn: async () => {
      const page = await base44.entities.Thread.list({ sort: "-created_date", limit: 40 });
      // Agent conversations belong to their own section, so they stay out of the assistant history.
      return (page.items ?? []).filter((thread) => !thread.agent);
    },
  });

  const messagesQuery = useQuery({
    queryKey: ["messages", activeThreadId],
    enabled: Boolean(activeThreadId),
    queryFn: async () => {
      const page = await base44.entities.Message.filter(
        { thread_id: activeThreadId },
        { sort: "created_date", limit: 200 }
      );
      return page.items ?? [];
    },
  });

  const threads = threadsQuery.data ?? [];
  const messages = messagesQuery.data ?? [];
  const activeThread = threads.find((thread) => thread.id === activeThreadId) ?? null;

  // A thread carries its project, so reopening it from history keeps the bridge.
  const effectiveProjectId = projectId ?? activeThread?.project_id ?? null;

  const projectQuery = useQuery({
    queryKey: ["project", effectiveProjectId],
    enabled: Boolean(effectiveProjectId),
    queryFn: () => base44.entities.Project.get(effectiveProjectId),
  });

  const runQuery = useQuery({
    queryKey: ["run", activeThreadId],
    enabled: Boolean(activeThreadId),
    queryFn: () => listRuns({ data: { threadId: activeThreadId } }),
    refetchInterval: sending ? 15000 : false,
  });

  const streamed = useRunStream(liveRunId);
  const project = projectQuery.data;
  // The live run wins over the stored one, so the panel follows the worker in real time.
  const run = streamed.run ?? runQuery.data ?? null;

  // The plan comes from the brain's own task rows: real states, never a guess.
  const planQuery = useQuery({
    queryKey: ["plan", run?.id],
    enabled: Boolean(run?.id),
    queryFn: () => planForRun({ data: { runId: run.id } }),
    refetchInterval: streamed.isActive ? 9000 : false,
  });
  const planTasks = planQuery.data?.tasks ?? [];
  const planIntent = planQuery.data?.intent ?? null;

  const plan = useMemo(() => {
    if (run?.steps?.length) return run.steps;
    const withPlan = [...messages].reverse().find((message) => message.role === "assistant" && message.steps?.length);
    return withPlan?.steps ?? [];
  }, [run, messages]);

  const liveStatus = streamed.run?.status;
  useEffect(() => {
    if (!liveStatus) return;
    if (!["completed", "failed", "cancelled", "stopped", "interrupted"].includes(liveStatus)) return;
    setSending(false);
    queryClient.invalidateQueries({ queryKey: ["messages", activeThreadId] });
    queryClient.invalidateQueries({ queryKey: ["threads"] });
    queryClient.invalidateQueries({ queryKey: ["run", activeThreadId] });
    queryClient.invalidateQueries({ queryKey: ["plan", streamed.run?.id] });
    if (effectiveProjectId) queryClient.invalidateQueries({ queryKey: ["project", effectiveProjectId] });
    if (liveStatus === "completed" && streamed.run?.applied_files?.length) {
      toast.success(
        `${streamed.run.applied_files.length} file${streamed.run.applied_files.length === 1 ? "" : "s"} updated in ${project?.name ?? "your project"}`
      );
    }
    if (liveStatus === "failed") toast.error(streamed.run?.summary || "The task failed.");
  }, [liveStatus]);

  const attachFiles = async (fileList) => {
    if (!fileList?.length) return;
    setUploading(true);
    try {
      const added = [];
      for (const file of Array.from(fileList)) {
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
        added.push({ name: file.name, file_uri });
      }
      setAttachments((current) => [...current, ...added]);
    } catch {
      toast.error("That file could not be uploaded.");
    } finally {
      setUploading(false);
    }
  };

  const runTurn = async ({ text, runId }) => {
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    const outgoing = attachments;
    setAttachments([]);

    try {
      let threadId = activeThreadId;
      if (!threadId) {
        const thread = await base44.entities.Thread.create({
          title: text.slice(0, 60),
          project_id: effectiveProjectId ?? undefined,
          message_count: 0,
        });
        threadId = thread.id;
        setActiveThreadId(thread.id);
      }

      await base44.entities.Message.create({
        thread_id: threadId,
        role: "user",
        content: text,
        attachments: outgoing.map((item) => ({ name: item.name, file_uri: item.file_uri })),
      });
      queryClient.invalidateQueries({ queryKey: ["messages", threadId] });

      // The task is stored in the queue first; the worker runs it and writes the answer itself,
      // so closing this tab cannot lose the work.
      const queued = await enqueueTask({
        data: {
          prompt: text,
          history: messages.slice(-10).map((message) => ({ role: message.role, content: message.content })),
          threadId,
          projectId: effectiveProjectId ?? undefined,
          attachmentNames: outgoing.map((item) => item.name),
          priority: runId ? 4 : 5,
        },
      });
      setLiveRunId(queued.runId);
    } catch {
      toast.error("The task could not be queued. Please try again.");
      setSending(false);
    }
  };

  const send = () => runTurn({ text: draft.trim() });

  const resume = async (previous) => {
    if (!previous?.id) return;
    setSending(true);
    try {
      const queued = await retryRun({ data: { runId: previous.id } });
      setLiveRunId(queued.runId);
    } catch {
      setSending(false);
      toast.error("That task could not be restarted.");
    }
  };

  const stop = async () => {
    if (run?.id) {
      try {
        await cancelRun({ data: { runId: run.id } });
      } catch {
        /* the run keeps its stored state */
      }
    }
    setSending(false);
    toast("Stopped. Anything already written stays saved.");
  };

  const newChat = () => {
    setActiveThreadId(null);
    setDraft("");
    setAttachments([]);
    setHistoryOpen(false);
    queryClient.removeQueries({ queryKey: ["messages", null] });
  };

  const openThread = (id) => {
    setActiveThreadId(id);
    setHistoryOpen(false);
    setRunOpen(false);
  };

  const deleteThread = async (id) => {
    try {
      await base44.entities.Message.deleteMany({ thread_id: id });
      await base44.entities.TaskRun.deleteMany({ thread_id: id });
      await base44.entities.Thread.delete(id);
      if (activeThreadId === id) setActiveThreadId(null);
      queryClient.invalidateQueries({ queryKey: ["threads"] });
    } catch {
      toast.error("That task could not be deleted.");
    }
  };

  const chat = (
    <div className="relative flex h-full min-h-0 flex-col">
      <AssistantChat messages={messages} pending={sending} onSuggestion={(value) => setDraft(value)} />

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-border bg-background/80 px-4 pt-2">
          {attachments.map((attachment) => (
            <span
              key={attachment.file_uri}
              className="flex items-center gap-1 rounded-full border border-border bg-white py-0.5 pl-2 pr-1 text-[10.5px] font-medium text-foreground"
            >
              <span className="max-w-[140px] truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((current) => current.filter((item) => item.file_uri !== attachment.file_uri))}
                aria-label={`Remove ${attachment.name}`}
                className="grid h-4 w-4 place-items-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X size={9} />
              </button>
            </span>
          ))}
        </div>
      )}

      <AssistantComposer
        value={draft}
        onChange={setDraft}
        onSend={send}
        sending={sending}
        onStop={stop}
        uploading={uploading}
        onFiles={attachFiles}
      />

      <button
        type="button"
        onClick={() => setRunOpen(true)}
        className="absolute bottom-[122px] right-4 flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-[11px] font-semibold text-foreground shadow-soft xl:hidden"
      >
        <Monitor size={12} /> Computer
      </button>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:h-screen">
      <AssistantHeader
        threads={threads}
        activeThreadId={activeThreadId}
        onNew={newChat}
        onOpenHistory={() => setHistoryOpen(true)}
        project={project}
      />

      {project ? (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-accent/40 px-3 py-1.5">
          <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-foreground/80">
            <FolderCode size={12} className="shrink-0 text-primary" />
            <span className="shrink-0">Working on</span>
            <span className="truncate font-semibold text-foreground">{project.name}</span>
          </span>
          <Link
            to="/creator"
            search={{ project: project.id }}
            className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
          >
            Open in Creator
          </Link>
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        {wide ? (
          <PanelGroup direction="horizontal" autoSaveId="nexus-assistant-split" className="min-h-0 flex-1">
            <Panel defaultSize={64} minSize={42} className="min-h-0">
              <div className="relative flex h-full min-h-0 flex-col">{chat}</div>
            </Panel>
            <PanelResizeHandle className="w-1.5 bg-border/70 transition-colors hover:bg-primary/40" />
            <Panel defaultSize={36} minSize={24} maxSize={58} className="min-h-0">
              <RunPanel
                run={run}
                steps={plan}
                events={streamed.events}
                tasks={planTasks}
                intent={planIntent}
                onContinue={resume}
              />
            </Panel>
          </PanelGroup>
        ) : (
          <div className="relative flex min-h-0 flex-1 flex-col">{chat}</div>
        )}
      </div>

      <Sheet open={runOpen} onOpenChange={setRunOpen}>
        <SheetContent side="bottom" className="h-[88vh] border-t border-border bg-background p-0">
          <RunPanel
            run={run}
            steps={plan}
            events={streamed.events}
            tasks={planTasks}
            intent={planIntent}
            onContinue={resume}
          />
        </SheetContent>
      </Sheet>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-[300px] border-l border-border bg-white p-0">
          <div className="border-b border-border px-4 py-3">
            <p className="text-[13px] font-bold text-foreground">Tasks & chats</p>
          </div>
          <ul className="max-h-[70vh] overflow-y-auto p-2">
            {threads.length === 0 && (
              <li className="px-2 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
                No conversations yet. Ask the assistant something to start one.
              </li>
            )}
            {threads.map((thread) => (
              <li key={thread.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openThread(thread.id)}
                  className={
                    "min-w-0 flex-1 truncate rounded-lg px-2.5 py-2 text-left text-[12px] " +
                    (thread.id === activeThreadId
                      ? "bg-accent font-semibold text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground")
                  }
                >
                  {thread.title}
                </button>
                <button
                  type="button"
                  onClick={() => deleteThread(thread.id)}
                  aria-label="Delete conversation"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground/60 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}