import { useEffect, useRef, useState } from "react";
import { getDashboardWsUrl } from "../api/client";

export interface DashboardEvent {
  type: string;
  payload: unknown;
  at: string;
}

export function useDashboardSocket(onEvent: (event: DashboardEvent) => void) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let cancelled = false;

    function connect() {
      socket = new WebSocket(getDashboardWsUrl());
      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        if (!cancelled) reconnectTimer = window.setTimeout(connect, 3000);
      };
      socket.onerror = () => socket?.close();
      socket.onmessage = (e) => {
        try {
          onEventRef.current(JSON.parse(e.data));
        } catch {
          // 형식이 다른 메시지는 무시
        }
      };
    }

    connect();
    return () => {
      cancelled = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  return { connected };
}
