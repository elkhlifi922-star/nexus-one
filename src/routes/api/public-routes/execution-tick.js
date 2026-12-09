import { createFileRoute } from "@tanstack/react-router";
import { secrets } from "base44:runtime";
import { drain } from "@/lib/execution/worker.server";
import { computerConfig } from "@/lib/computer-client.server";

/**
 * Execution tick.
 *
 * The only entry point that runs the queue while nobody has the app open: any
 * cron POSTs here with the shared secret, and the worker sweeps dead leases and
 * executes the runs that are due. Everything it touches goes through the queue
 * (atomic claim, lease, project lock), so overlapping ticks cannot run the same
 * task twice.
 *
 *   POST /api/public-routes/execution-tick
 *   header: x-nexus-tick: <EXECUTION_TICK_SECRET>   (or Authorization: Bearer <secret>)
 *
 * The secret is only ever compared: it is never returned, echoed or logged, and
 * a wrong value is rejected in constant time. GET is the readiness probe: it
 * says whether the secret is configured and how the queue looks, and nothing
 * that would reveal the value.
 */

const HEADER = "x-nexus-tick";
const ACTIVE_STATUSES = ["claimed", "running", "verifying"];

const isConfigured = () => Boolean(secrets.get("EXECUTION_TICK_SECRET"));

/** Constant-time comparison, so a wrong guess cannot be recovered by timing. */
function sameSecret(given, expected) {
  const a = new TextEncoder().encode(String(given ?? ""));
  const b = new TextEncoder().encode(String(expected ?? ""));
  let diff = a.length ^ b.length;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return diff === 0;
}

function authorized(request) {
  const expected = secrets.get("EXECUTION_TICK_SECRET");
  if (!expected) return false;
  const given =
    request.headers.get(HEADER) ||
    (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return Boolean(given) && sameSecret(given, expected);
}

export const Route = createFileRoute("/api/public-routes/execution-tick")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        if (!authorized(request)) {
          return Response.json(
            { ok: false, error: "Unauthorized", configured: isConfigured() },
            { status: 401 }
          );
        }
        const client = context.getBase44().asServiceRole;
        const results = await drain(client, { max: 3 });
        return Response.json({ ok: true, drained: results.length, results });
      },
      GET: async ({ context }) => {
        const client = context.getBase44().asServiceRole;
        const count = (query) => client.entities.TaskRun.count(query).catch(() => null);
        const [queued, active, failed] = await Promise.all([
          count({ status: "queued" }),
          count({ status: { $in: ACTIVE_STATUSES } }),
          count({ status: "failed" }),
        ]);
        return Response.json({
          ok: true,
          tick: { configured: isConfigured() },
          queue: { queued, active, failed },
          computer: { configured: computerConfig().connected },
          hint: "POST with the x-nexus-tick header to drain the queue.",
        });
      },
    },
  },
});