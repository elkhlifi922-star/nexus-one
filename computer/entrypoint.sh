#!/usr/bin/env bash
# Starts the desktop stack, then the agent. Each piece is a real process on this
# host: Xvfb is the screen, xfce4 is the desktop, x11vnc exports it, websockify
# turns that into a websocket, and the agent is what the workspace calls.
set -euo pipefail

SCREEN="${SCREEN:-1440x900x24}"

Xvfb "$DISPLAY" -screen 0 "$SCREEN" -nolisten tcp &
sleep 1

xfce4-session &
sleep 2

x11vnc -display "$DISPLAY" -forever -shared -nopw -rfbport 5900 -quiet &
sleep 1

websockify --web /usr/share/novnc 6080 localhost:5900 &
sleep 1

exec node /opt/nexus/server.mjs