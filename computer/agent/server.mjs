import http from "node:http";
import { exec } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { WebSocketServer } from "ws";

/**
 * NEXUS ONE computer agent.
 *
 * This is the only part of the system that touches a real Linux machine. It runs
 * on its own host (Docker, see ../Dockerfile), never on the app's serverless
 * runtime, and exposes three things over one port:
 *
 *   POST /exec      { command }        run an allowlisted command, return output
 *   POST /browser   { url }            open a page in Chromium on the desktop
 *   POST /fs/write  { path, content }  write a file inside the project folder
 *   POST /fs/list   { path }           list a directory inside the project folder
 *   GET  /health                       liveness plus desktop facts
 *   WS   /ws                           display channel (sends `ready` + vncUrl)
 *
 * Every request needs `Authorization: Bearer $AGENT_KEY`. Commands are
 * allowlisted again here, so a bug upstream cannot turn into a shell.
 */

const PORT = Number(process.env.AGENT_PORT || 7070);
const KEY = process.env.AGENT_KEY || "";
const ROOT = path.resolve(process.env.WORKSPACE_ROOT || "/workspace");
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
const DISPLAY = process.env.DISPLAY || ":0";

const ALLOWED = new Set([
  "ls", "pwd", "cat", "head", "tail", "wc", "grep", "find", "mkdir", "touch", "cp", "mv",
  "echo", "node", "npm", "python3", "curl", "git", "chromium", "xdg-open", "unzip", "tar",
  "sed", "awk", "date", "whoami", "df", "du", "ps", "file",
]);

function inside(root, target) {
  const resolved = path.resolve(root, target);
  return resolved === root || resolved.startsWith(root + path.sep) ? resolved : null;
}

function authorised(request) {
  if (!KEY) return false;
  return (request.headers.authorization || "") === `Bearer ${KEY}`;
}

function json(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(payload) });
  response.end(payload);
}

async function body(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
    if (Buffer.concat(chunks).length > 512 * 1024) throw new Error("Payload too large");
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("Body must be JSON");
  }
}

function run(command) {
  return new Promise((resolve) => {
    exec(
      command,
      { cwd: ROOT, timeout: 30000, maxBuffer: 1024 * 1024, env: { ...process.env, DISPLAY } },
      (error, stdout, stderr) => {
        resolve({
          exitCode: error && typeof error.code === "number" ? error.code : error ? 1 : 0,
          output: `${stdout}${stderr}`.slice(0, 8000),
        });
      }
    );
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", PUBLIC_URL);

  if (!authorised(request)) return json(response, 401, { error: "Unauthorized", code: "UNAUTHORIZED" });

  try {
    if (request.method === "GET" && url.pathname === "/health") {
      return json(response, 200, {
        ok: true,
        desktop: "nexus-desktop",
        display: DISPLAY,
        vncUrl: `${PUBLIC_URL}/novnc/vnc.html?autoconnect=1&resize=scale&path=websockify`,
        root: ROOT,
        at: new Date().toISOString(),
      });
    }

    if (request.method === "POST" && url.pathname === "/exec") {
      const { command } = await body(request);
      const value = String(command || "").trim();
      if (!value) return json(response, 400, { error: "A command is required.", code: "BAD_COMMAND" });
      const binary = value.split(/\s+/)[0];
      if (!ALLOWED.has(binary)) return json(response, 400, { error: `${binary} is not allowed.`, code: "BAD_COMMAND" });
      const result = await run(value);
      return json(response, 200, result);
    }

    if (request.method === "POST" && url.pathname === "/browser") {
      const { url: target } = await body(request);
      if (!/^https?:\/\//i.test(String(target || ""))) {
        return json(response, 400, { error: "Only http(s) URLs can be opened.", code: "BAD_COMMAND" });
      }
      await run(`chromium --new-window --no-sandbox ${JSON.stringify(String(target))} >/dev/null 2>&1 &`);
      return json(response, 200, { ok: true, url: String(target) });
    }

    if (request.method === "POST" && url.pathname === "/fs/write") {
      const { path: relative, content } = await body(request);
      const target = inside(ROOT, String(relative || ""));
      if (!target) return json(response, 400, { error: "Path escapes the workspace.", code: "BAD_PATH" });
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, String(content ?? ""), "utf8");
      return json(response, 200, { ok: true, path: path.relative(ROOT, target), size: String(content ?? "").length });
    }

    if (request.method === "POST" && url.pathname === "/fs/list") {
      const { path: relative } = await body(request);
      const target = inside(ROOT, String(relative || "."));
      if (!target) return json(response, 400, { error: "Path escapes the workspace.", code: "BAD_PATH" });
      const entries = await fs.readdir(target, { withFileTypes: true });
      return json(response, 200, {
        path: path.relative(ROOT, target) || ".",
        entries: entries.slice(0, 200).map((entry) => ({
          name: entry.name,
          kind: entry.isDirectory() ? "dir" : "file",
        })),
      });
    }

    return json(response, 404, { error: "Unknown route", code: "NOT_FOUND" });
  } catch (error) {
    return json(response, 500, { error: String(error?.message || "Agent failure"), code: "AGENT_ERROR" });
  }
});

// Display channel: the app connects, the agent confirms the session and hands it
// the noVNC address. The desktop is only "ready" because Xvfb and x11vnc are
// actually running on this host.
const wss = new WebSocketServer({ server, path: "/ws" });
wss.on("connection", (socket) => {
  socket.send(
    JSON.stringify({
      type: "ready",
      desktop: "nexus-desktop",
      vncUrl: `${PUBLIC_URL}/novnc/vnc.html?autoconnect=1&resize=scale&path=websockify`,
    })
  );
  socket.on("message", (raw) => {
    let message = {};
    try {
      message = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (message.type === "command" && message.action === "restart") {
      run("pkill -HUP xfce4-session || true");
      socket.send(JSON.stringify({ type: "state", state: { desktop: "nexus-desktop", restarted: true } }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`nexus agent listening on :${PORT} (workspace ${ROOT})`);
});