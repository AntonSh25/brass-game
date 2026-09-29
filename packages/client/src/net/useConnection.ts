import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, ServerMsg } from '@brass/server/src/protocol';
import { initialConnState, reduce, type ConnState } from './reducer';

const RECONNECT_DELAY_MS = 2000;

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

function tokenKey(room: string): string {
  return `brass:${room}`;
}

function readToken(room: string): string | null {
  try {
    return localStorage.getItem(tokenKey(room));
  } catch {
    return null;
  }
}

function writeToken(room: string, token: string): void {
  try {
    localStorage.setItem(tokenKey(room), token);
  } catch {
    // localStorage недоступен (приватный режим и т.п.) — переподключение
    // по токену в этой вкладке просто не сработает.
  }
}

export interface UseConnection extends ConnState {
  send(msg: ClientMsg): void;
}

/**
 * Держит одно WebSocket-соединение с сервером Brass, переигрывая серверные
 * сообщения через чистый редьюсер `reduce`. При обрыве соединения — авто-
 * переподключение раз в 2с; если для комнаты из URL/последнего `joined`
 * сохранён токен — при повторном открытии сразу шлётся `resume`.
 */
export function useConnection(): UseConnection {
  const [state, setState] = useState<ConnState>(initialConnState);
  const wsRef = useRef<WebSocket | null>(null);
  const roomRef = useRef<string | undefined>(new URLSearchParams(location.search).get('room') ?? undefined);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let stopped = false;

    function connect(): void {
      const ws = new WebSocket(wsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setState((s) => ({ ...s, status: 'open' }));
        const room = roomRef.current;
        if (room) {
          const token = readToken(room);
          if (token) {
            const resume: ClientMsg = { t: 'resume', room, token };
            ws.send(JSON.stringify(resume));
          }
        }
      };

      ws.onmessage = (ev) => {
        let msg: ServerMsg;
        try {
          msg = JSON.parse(ev.data as string) as ServerMsg;
        } catch {
          return;
        }
        if (msg.t === 'joined') {
          roomRef.current = msg.room;
          writeToken(msg.room, msg.token);
        }
        setState((s) => reduce(s, msg));
      };

      ws.onclose = () => {
        setState((s) => ({ ...s, status: 'closed' }));
        if (!stopped) {
          reconnectTimer.current = setTimeout(connect, RECONNECT_DELAY_MS);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
        reconnectTimer.current = null;
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  return { ...state, send };
}
