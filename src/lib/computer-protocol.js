/**
 * Wire contract between the workspace and a Linux desktop engine.
 *
 * The engine is a WebSocket server that speaks this envelope. Two transports
 * are supported on purpose:
 *
 *   1. Display protocol: the engine sends `{type:"ready", desktop, vncUrl}` and
 *      the browser attaches a noVNC `RFB` client to the mount node using
 *      `vncUrl` (or the same socket, if the engine proxies RFB itself).
 *   2. Message protocol: the engine drives the surface itself and reports state
 *      with `{type:"state"}`.
 *
 * Nothing here fakes a desktop: without an engine the workspace stays offline.
 */
export const PROTOCOL_VERSION = 1;

export const CAPABILITIES = ["display", "pointer", "keyboard", "clipboard"];

export function helloMessage() {
  return { type: "hello", protocol: PROTOCOL_VERSION, capabilities: CAPABILITIES };
}

export function parseEngineMessage(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { type: "unknown" };
  }
  if (!data || typeof data !== "object") return { type: "unknown" };

  switch (data.type) {
    case "ready":
      return { type: "ready", desktop: data.desktop ?? "nexus-desktop", vncUrl: data.vncUrl ?? null };
    case "state":
      return { type: "state", state: data.state ?? null };
    case "error":
      return { type: "error", reason: String(data.reason ?? "The engine reported an error.") };
    case "closed":
      return { type: "closed", reason: String(data.reason ?? "The engine closed the session.") };
    default:
      return { type: "unknown", rawType: data.type };
  }
}

export function inputMessage(event) {
  return { type: "input", event };
}

export const MOUNT_NODE_ID = "nexus-computer-surface";