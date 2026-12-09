import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { modelConfig } from "@/lib/ai-provider.server";
import { computerConfig } from "@/lib/computer-client.server";

/**
 * What is actually reachable from this workspace. The interface reads this to
 * report a truthful status instead of pretending an engine is running.
 */
export const engineStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const config = modelConfig();
    const computer = computerConfig();
    return {
      virtualComputer: {
        wsUrl: computer.wsUrl,
        hasControl: computer.connected,
      },
      assistant: {
        provider: config.provider,
        providerLabel: config.providerLabel,
        model: config.model,
        providerFallback: config.providerFallback,
      },
    };
  });