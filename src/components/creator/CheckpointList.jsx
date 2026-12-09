import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { listCheckpoints, restoreCheckpoint } from "@/lib/project-fns";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Safe copies of the project, with a one-click restore. */
export default function CheckpointList({ projectId, onRestored }) {
  const queryClient = useQueryClient();
  const [restoring, setRestoring] = useState(null);

  const query = useQuery({
    queryKey: ["checkpoints", projectId],
    enabled: Boolean(projectId),
    queryFn: () => listCheckpoints({ data: { projectId } }),
  });

  const checkpoints = query.data ?? [];

  const restore = async (checkpoint) => {
    setRestoring(checkpoint.id);
    try {
      const result = await restoreCheckpoint({ data: { checkpointId: checkpoint.id } });
      await queryClient.invalidateQueries({ queryKey: ["checkpoints", projectId] });
      await onRestored?.();
      toast.success(`Restored ${result.restored} file${result.restored === 1 ? "" : "s"}`);
    } catch {
      toast.error("That checkpoint could not be restored.");
    } finally {
      setRestoring(null);
    }
  };

  if (query.isLoading) {
    return <p className="text-[11.5px] text-muted-foreground">Loading checkpoints…</p>;
  }

  if (!checkpoints.length) {
    return (
      <p className="rounded-xl border border-dashed border-border p-3 text-[11.5px] leading-relaxed text-muted-foreground">
        No checkpoints yet. One is saved automatically before the assistant changes files.
      </p>
    );
  }

  return (
    <ul className="space-y-1.5">
      {checkpoints.map((checkpoint) => (
        <li key={checkpoint.id} className="rounded-xl border border-border p-2.5">
          <div className="flex items-start gap-2">
            <ShieldCheck size={13} className="mt-0.5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold leading-snug text-foreground">{checkpoint.label}</p>
              <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                {checkpoint.file_count} file{checkpoint.file_count === 1 ? "" : "s"} · {formatDate(checkpoint.created_date)}
              </p>
              <button
                type="button"
                onClick={() => restore(checkpoint)}
                disabled={restoring === checkpoint.id}
                className="mt-1.5 flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-[10.5px] font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                <RotateCcw size={10} /> {restoring === checkpoint.id ? "Restoring…" : "Restore"}
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}