import { useCallback, useEffect, useRef, useState } from "react";

type ConnectionStatus = "connecting" | "connected" | "disconnected";

export function useWebSocket(url: string) {
  const socketRef = useRef<WebSocket | null>(null);

  const listenersRef = useRef(new Set<(message: Record<string, any>) => void>());

  const pendingRef = useRef<
    Array<string | ArrayBuffer | ArrayBufferView | Blob>
  >([]);

  const [status, setStatus] = useState<ConnectionStatus>("disconnected");

  const connect = useCallback(() => {
    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.OPEN ||
        socketRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    setStatus("connecting");

    const socket = new WebSocket(url);

    socketRef.current = socket;

    socket.onopen = () => {
      setStatus("connected");

      while (pendingRef.current.length) {
        const message = pendingRef.current.shift();

        if (message) {
          socket.send(message);
        }
      }
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        for (const listener of listenersRef.current) {
          listener(message);
        }
      } catch (error) {
        console.error("Invalid WebSocket message:", error);
      }
    };

    socket.onclose = () => {
      if (socketRef.current === socket) {
        socketRef.current = null;
      }

      setStatus("disconnected");
    };
  }, [url]);

  const send = useCallback(
    (message: string | ArrayBuffer | ArrayBufferView | Blob) => {
      const socket = socketRef.current;

      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(message);

        return;
      }

      pendingRef.current.push(message);
    },
    [],
  );

  const subscribe = useCallback((listener: (message: Record<string, any>) => void) => {
    listenersRef.current.add(listener);

    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const close = useCallback(() => {
    pendingRef.current = [];

    socketRef.current?.close();

    socketRef.current = null;
  }, []);

  return {
    connect,
    send,
    subscribe,
    close,
    status,
  };
}
