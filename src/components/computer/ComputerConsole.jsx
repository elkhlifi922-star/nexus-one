import { useState } from "react";
import { CornerDownLeft, Terminal } from "lucide-react";
import { computerCommand } from "@/lib/execution-fns";
import { useRunStream } from "@/lib/execution-stream";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Runs a real command inside the virtual computer through the queue.
 * With no computer connected it says so instead of pretending to run anything.
 */
export default function ComputerConsole({ connected, projectId }) {
  const [command, setCommand] = useState("ls -la");
  const [runId, setRunId] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const { run, events, isActive } = useRunStream(runId);

  const output = events.filter((event) => ["output", "command", "failed"].includes(event.type));
  const last = output[output.length - 1];

  const submit = async (event) => {
    event.preventDefault();
    if (!command.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await computerCommand({ data: { command: command.trim(), projectId } });
      if (!result.connected) {
        setRunId(null);
        setError(result.reason);
        return;
      }
      setRunId(result.runId);
    } catch {
      setError("That command could not be queued.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          <Terminal size={12} /> Run inside the computer
        </p>
        <span className="text-[10.5px] font-medium text-muted-foreground">
          {isActive ? "Running…" : run ? `${run.status}` : connected ? "Ready" : "Not connected"}
        </span>
      </div>

      <form onSubmit={submit} className="mt-2.5 flex gap-2">
        <Input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="ls -la"
          aria-label="Command to run in the virtual computer"
          className="font-mono text-[12px]"
        />
        <Button type="submit" size="sm" disabled={sending || isActive} className="shrink-0">
          <CornerDownLeft size={13} /> Run
        </Button>
      </form>

      {!connected ? (
        <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          No computer engine is connected, so nothing can run here yet. Point the workspace at the agent in{" "}
          <span className="font-mono text-[10.5px]">computer/</span> and the same command runs on a real Linux desktop.
        </p>
      ) : null}

      {error ? <p className="mt-2.5 text-[11px] leading-relaxed text-red-600">{error}</p> : null}

      {last ? (
        <pre className="mt-2.5 max-h-48 overflow-auto rounded-xl bg-foreground/[0.04] p-2.5 font-mono text-[10.5px] leading-relaxed text-foreground/85">
          {last.detail || last.message}
        </pre>
      ) : null}
    </div>
  );
}