import { useCallback, useEffect, useRef, useState } from "react";
import { engineStatus } from "@/lib/server-fns";
import { helloMessage, MOUNT_NODE_ID, parseEngineMessage } from "@/lib/computer-protocol";

const OFFLINE_REASON =
  "No virtual computer engine is connected to this workspace yet. Once it is, the live Linux desktop streams here.";

/**
 * Client for the Virtual Computer engine.
 *
 * The window is a real display surface: the engine's WebSocket is opened, the
 * hello envelope is sent, and the engine's own `ready` message is what turns the
 * state to connected. The mount node it renders into is exposed as `mountNode`,
 * which is where a noVNC RFB client attaches. Nothing is simulated — with no
 * engine configured the state stays offline.
 */
export function useVirtualComputer() {
  const [status, setStatus] = useState("checking");
  const [reason, setReason] = useState("");
  const [control, setControl] = useState(false);
  const [engine, setEngine] = useState(null);
  const [desktop, setDesktop] = useState(null);
  const [vncUrl, setVncUrl] = useState(null);
  const socketRef = useRef(null);
  const mountRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    engineStatus()
      .then((config) => {
        if (cancelled) return;
        const computer = config?.virtualComputer ?? null;
        setEngine(computer);
        if (!computer?.wsUrl) {
          setStatus("offline");
          setReason(OFFLINE_REASON);
        } else {
          setStatus("idle");
          setReason("Engine configured — connect to start the desktop.");
        }
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("offline");
        setReason("The engine status could not be read from the workspace.");
      });

    return () => {
      cancelled = true;
      socketRef.current?.close();
    };
  }, []);

  const connect = useCallback(() => {
    const url = engine?.wsUrl;
    if (!url) {
      setStatus("offline");
      setReason(OFFLINE_REASON);
      return;
    }

    setStatus("connecting");
    setReason("Waiting for the engine to confirm the session.");
    try {
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify(helloMessage()));
      };

      socket.onmessage = (event) => {
        const message = parseEngineMessage(event.data);
        if (message.type === "ready") {
          setDesktop(message.desktop);
          setVncUrl(message.vncUrl ?? null);
          setStatus("connected");
          setReason("");
        } else if (message.type === "state") {
          setDesktop(message.state?.desktop ?? null);
        } else if (message.type === "error" || message.type === "closed") {
          setStatus("offline");
          setReason(message.reason);
          setControl(false);
        }
      };

      socket.onclose = () => {
        setStatus((current) => (current === "connected" ? "offline" : current));
        setReason("The connection to the engine closed.");
        setControl(false);
      };

      socket.onerror = () => {
        setStatus("offline");
        setReason("The engine did not answer.");
      };
    } catch {
      setStatus("offline");
      setReason("The engine address is not reachable.");
    }
  }, [engine]);

  const send = useCallback((action) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(action));
    }
  }, []);

  const restart = useCallback(() => {
    send({ type: "command", action: "restart" });
  }, [send]);

  const stop = useCallback(() => {
    send({ type: "command", action: "stop" });
    socketRef.current?.close();
    socketRef.current = null;
    setControl(false);
    setVncUrl(null);
    setStatus("offline");
    setReason("The computer was stopped. Start it again to continue.");
  }, [send]);

  /** The node a display client renders into. */
  const mountNode = useCallback((node) => {
    mountRef.current = node ?? null;
  }, []);

  return {
    status,
    reason,
    control,
    setControl,
    connect,
    restart,
    stop,
    mountNode,
    mountNodeId: MOUNT_NODE_ID,
    desktop,
    vncUrl,
    isConnected: status === "connected",
    hasEngine: Boolean(engine?.wsUrl),
    hasControl: Boolean(engine?.hasControl),
  };
}