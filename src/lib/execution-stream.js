import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { recoverRuns, runEvents } from "@/lib/execution-fns";

const ACTIVE = ["queued", "claimed", "running", "verifying", "waiting"];

/**
 * Live view of one run.
 *
 * The entity subscription is the fast path: an event written by the worker
 * arrives here the moment it happens. A slow poll backs it up, so a dropped
 * socket or a missed message still catches up instead of freezing the panel.
 */
export function useRunStream(runId) {
  const [run, setRun] = useState(null);
  const [events, setEvents] = useState([]);
  const kickedAt = useRef(0);

  useEffect(() => {
    if (!runId) {
      setRun(null);
      setEvents([]);
      return undefined;
    }

    let alive = true;
    // A run that reached its end never changes again: polling it would keep
    // asking the server for the same row on every open tab.
    let finished = false;

    const load = async () => {
      const [record, list] = await Promise.all([
        base44.entities.TaskRun.get(runId).catch(() => null),
        runEvents({ data: { runId } }).catch(() => []),
      ]);
      if (!alive) return;
      if (record) setRun(record);
      if (record && !ACTIVE.includes(record.status)) finished = true;
      setEvents(list ?? []);
    };
    load();

    const unsubscribeEvents = base44.entities.TaskEvent.subscribe((event) => {
      const record = event?.data;
      if (!alive || !record || record.run_id !== runId) return;
      setEvents((current) =>
        current.some((item) => item.id === record.id)
          ? current
          : [...current, record].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
      );
    });

    const unsubscribeRun = base44.entities.TaskRun.subscribe((event) => {
      if (!alive) return;
      if (event?.data?.id === runId) setRun(event.data);
    });

    const timer = setInterval(async () => {
      if (finished) return;
      const record = await base44.entities.TaskRun.get(runId).catch(() => null);
      if (!alive) return;
      if (record) setRun(record);
      if (record && !ACTIVE.includes(record.status)) {
        finished = true;
        return;
      }
      if (record && ACTIVE.includes(record.status)) {
        const list = await runEvents({ data: { runId } }).catch(() => null);
        if (alive && list) setEvents(list);
      }
    }, 6000);

    return () => {
      alive = false;
      clearInterval(timer);
      unsubscribeEvents?.();
      unsubscribeRun?.();
    };
  }, [runId]);

  // A run that stepped aside for a locked project needs a later pass. While this
  // page is open it keeps the queue moving; a scheduler covers closed tabs.
  const waiting = run ? ["queued", "waiting"].includes(run.status) : false;
  useEffect(() => {
    if (!runId || !waiting) return undefined;
    const timer = setInterval(() => {
      if (Date.now() - kickedAt.current < 10000) return;
      kickedAt.current = Date.now();
      recoverRuns().catch(() => null);
    }, 6000);
    return () => clearInterval(timer);
  }, [runId, waiting]);

  return { run, events, isActive: run ? ACTIVE.includes(run.status) : false };
}