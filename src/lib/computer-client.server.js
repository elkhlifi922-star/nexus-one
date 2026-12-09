import { secrets } from "base44:runtime";

/**
 * Client for the virtual computer control plane.
 *
 * The workspace runs on Cloudflare Workers: it cannot start a container or keep
 * a process alive, so the Linux desktop lives on its own host (see `computer/`)
 * and this module talks to that host's agent over HTTP. With no agent
 * configured every call reports `COMPUTER_NOT_CONNECTED`; nothing is simulated.
 *
 *   COMPUTER_CONTROL_URL  base URL of the agent, e.g. https://computer.example.com
 *   COMPUTER_CONTROL_KEY  shared secret the agent expects as a bearer token
 *   VIRTUAL_COMPUTER_WS_URL  noVNC websocket the display surface connects to
 */

const ALLOWED_BINARIES = [
  "ls", "pwd", "cat", "head", "tail", "wc", "grep", "find", "mkdir", "touch", "cp", "mv",
  "echo", "node", "npm", "python3", "curl", "git", "chromium", "xdg-open", "unzip", "tar",
  "sed", "awk", "date", "whoami", "df", "du", "ps", "file",
];

const FORBIDDEN = /(^|[\s;&|])(sudo|su|shutdown|reboot|mkfs|mount|chown|rm\s+-rf\s+\/)/i;

export function computerConfig() {
  const controlUrl = String(secrets.get("COMPUTER_CONTROL_URL") ?? "").replace(/\/+$/, "");
  const key = String(secrets.get("COMPUTER_CONTROL_KEY") ?? "");
  return {
    controlUrl,
    wsUrl: secrets.get("VIRTUAL_COMPUTER_WS_URL") ?? null,
    connected: Boolean(controlUrl && key),
  };
}

function notConnected() {
  const error = new Error("No virtual computer is connected to this workspace.");
  error.code = "COMPUTER_NOT_CONNECTED";
  return error;
}

export function assertCommand(command) {
  const value = String(command ?? "").trim();
  if (!value) {
    const error = new Error("A command is required.");
    error.code = "BAD_COMMAND";
    throw error;
  }
  if (value.length > 500 || FORBIDDEN.test(value)) {
    const error = new Error("That command is not allowed on the virtual computer.");
    error.code = "BAD_COMMAND";
    throw error;
  }
  const binary = value.split(/\s+/)[0];
  if (!ALLOWED_BINARIES.includes(binary)) {
    const error = new Error(`\`${binary}\` is not on the allowlist for the virtual computer.`);
    error.code = "BAD_COMMAND";
    throw error;
  }
  return value;
}

async function call(path, body) {
  const config = computerConfig();
  if (!config.connected) throw notConnected();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(`${config.controlUrl}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secrets.get("COMPUTER_CONTROL_KEY")}`,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || `The computer agent answered ${response.status}.`);
      error.code = payload.code || "COMPUTER_ERROR";
      throw error;
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

export async function computerExec(command) {
  return call("/exec", { command: assertCommand(command) });
}

export async function computerBrowserOpen(url) {
  const value = String(url ?? "").trim();
  if (!/^https?:\/\//i.test(value)) {
    const error = new Error("Only http and https addresses can be opened.");
    error.code = "BAD_COMMAND";
    throw error;
  }
  return call("/browser", { url: value.slice(0, 2000) });
}

export async function computerWriteFile(path, content) {
  const target = String(path ?? "").trim();
  if (!target || target.includes("..") || target.startsWith("/")) {
    const error = new Error("Files can only be written inside the project folder.");
    error.code = "BAD_COMMAND";
    throw error;
  }
  return call("/fs/write", { path: target, content: String(content ?? "").slice(0, 200000) });
}

export async function computerListFiles(path = ".") {
  return call("/fs/list", { path: String(path || ".").slice(0, 200) });
}

export async function computerStatus() {
  if (!computerConfig().connected) {
    return { connected: false, reason: "No control plane is configured for this workspace." };
  }
  try {
    const health = await call("/health");
    return { connected: true, ...health };
  } catch (error) {
    return { connected: false, reason: String(error?.message ?? "The computer did not answer.") };
  }
}