# NEXUS ONE virtual computer.
#
# The app runs on Cloudflare Workers, which cannot start containers or keep a
# process alive. This image is the missing half: a real Linux desktop (XFCE over
# Xvfb, Chromium, x11vnc, noVNC) plus the agent the workspace talks to.
FROM debian:12-slim

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:0 \
    AGENT_PORT=7070 \
    WORKSPACE_ROOT=/workspace

RUN apt-get update && apt-get install -y --no-install-recommends \
      xvfb x11vnc xfce4 xfce4-terminal \
      novnc websockify \
      chromium \
      nodejs npm \
      fonts-dejavu-core procps curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/nexus
COPY agent/package.json ./package.json
RUN npm install --omit=dev && npm cache clean --force
COPY agent/server.mjs ./server.mjs
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh && mkdir -p /workspace

EXPOSE 7070 6080

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]