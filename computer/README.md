# NEXUS ONE — Virtual Computer host

The workspace runs on Cloudflare Workers through Base44. That runtime cannot
start a container, mount a filesystem or keep a process alive, so a real Linux
desktop cannot live there. This folder is the other half of the system: a small
host you run yourself, which the app drives over HTTP and WebSocket.

Nothing in here is a simulation. `Xvfb` is the screen, `xfce4` is the desktop,
`chromium` is the browser, `x11vnc` exports the screen and `websockify` serves
noVNC so the browser can show it.

## What runs where

| Piece | Where | Why |
| --- | --- | --- |
| Queue, worker, locks, events | Base44 (serverless) | Durable, no server to babysit |
| Model calls, file writes, verification | Base44 | Same |
| Linux desktop, commands, browser, files | this folder | Needs a container and a process that stays alive |

## Start it

```bash
cd computer
AGENT_KEY="$(openssl rand -hex 32)" PUBLIC_URL="http://YOUR_HOST:7070" docker compose up -d --build
```

Then set the app's secrets to match:

- `COMPUTER_CONTROL_URL` = `http://YOUR_HOST:7070`
- `COMPUTER_CONTROL_KEY` = the same `AGENT_KEY`
- `VIRTUAL_COMPUTER_WS_URL` = `ws://YOUR_HOST:7070/ws`

Behind a TLS proxy use `https://` and `wss://`. noVNC is served on port 6080 and
the agent returns its address in the `ready` message, so the display iframe knows
where to attach.

## API

All routes need `Authorization: Bearer $AGENT_KEY`.

| Route | Body | Result |
| --- | --- | --- |
| `GET /health` | – | desktop facts plus the noVNC address |
| `POST /exec` | `{ command }` | `{ exitCode, output }` |
| `POST /browser` | `{ url }` | opens Chromium on the desktop |
| `POST /fs/write` | `{ path, content }` | writes inside `/workspace` only |
| `POST /fs/list` | `{ path }` | directory listing inside `/workspace` |
| `WS /ws` | – | display channel, sends `ready` with `vncUrl` |

Commands are allowlisted twice: in the app and again in the agent. Paths are
resolved inside `/workspace` and rejected if they escape it. The container runs
with `no-new-privileges` and no host mounts.

## Cost

One 2 vCPU / 4 GB VPS is enough for a single desktop and costs roughly
$12–24 per month (Hetzner, DigitalOcean, Scaleway). Each additional concurrent
desktop needs its own container and roughly 2 GB of RAM. The Base44 side adds no
fixed cost: worker time is billed as normal function execution.
