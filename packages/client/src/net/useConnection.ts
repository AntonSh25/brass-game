import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, ServerMsg } from '@brass/server/src/protocol';
import { initialConnState, reduce, type ConnState } from './reducer';
import { classifyError, shouldAutoResume } from './sessionPolicy';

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

function removeToken(room: string): void {
  try {
    localStorage.removeItem(tokenKey(room));
  } catch {
    // недоступен — и удалять нечего.
  }
}

/** Комната из ?room=CODE — читается один раз при первом рендере. */
function initialRoomFromQuery(): string | undefined {
  try {
    return new URLSearchParams(location.search).get('room') ?? undefined;
  } catch {
    return undefined;
  }
}

export interface UseConnection extends ConnState {
  /** Эту вкладку вытеснила другая (та же учётка сидит в комнате из другого места). */
  displaced: boolean;
  send(msg: ClientMsg): void;
  /** Явно забрать место обратно после вытеснения — шлёт `resume` этим сокетом. */
  takeOver(): void;
}

/**
 * Держит одно WebSocket-соединение с сервером Brass, переигрывая серверные
 * сообщения через чистый редьюсер `reduce`. При обрыве соединения — авто-
 * переподключение раз в 2с; если для отслеживаемой комнаты сохранён токен и
 * вкладку не вытеснили — при (пере)подключении сразу шлётся `resume`
 * (решение принимает чистая `shouldAutoResume`).
 *
 * Если эту вкладку вытеснили (сервер прислал DISPLACED_REASON), автo-resume
 * подавляется до явного `takeOver()` — токен при этом НЕ удаляется из
 * localStorage: он общий для всех вкладок этого источника, и активная
 * вкладка должна остаться с ним. Если же наш собственный `resume` не удался
 * (ошибка пришла в ответ именно на него), токен для той комнаты удаляется, и
 * вкладка возвращается в состояние «свежего визита».
 */
export function useConnection(): UseConnection {
  const [state, setState] = useState<ConnState>(initialConnState);
  const [displaced, setDisplaced] = useState(false);
  const [initialRoom] = useState(initialRoomFromQuery);

  const wsRef = useRef<WebSocket | null>(null);
  const roomRef = useRef<string | undefined>(initialRoom);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const displacedRef = useRef(false);
  const pendingResumeRef = useRef(false);

  const sendResume = useCallback((ws: WebSocket, room: string, token: string) => {
    pendingResumeRef.current = true;
    const resume: ClientMsg = { t: 'resume', room, token };
    ws.send(JSON.stringify(resume));
  }, []);

  useEffect(() => {
    let stopped = false;

    function connect(): void {
      const ws = new WebSocket(wsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setState((s) => ({ ...s, status: 'open' }));
        const room = roomRef.current;
        const token = room ? readToken(room) : null;
        if (shouldAutoResume({ displaced: displacedRef.current, hasToken: Boolean(token), room })) {
          sendResume(ws, room as string, token as string);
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
          pendingResumeRef.current = false;
          displacedRef.current = false;
          setDisplaced(false);
          roomRef.current = msg.room;
          writeToken(msg.room, msg.token);
        } else if (msg.t === 'error') {
          const outcome = classifyError(msg.reason, pendingResumeRef.current);
          pendingResumeRef.current = false;
          if (outcome === 'displaced') {
            displacedRef.current = true;
            setDisplaced(true);
          } else if (outcome === 'failed-resume') {
            const room = roomRef.current;
            if (room) removeToken(room);
            roomRef.current = undefined;
          }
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
  }, [sendResume]);

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const takeOver = useCallback(() => {
    displacedRef.current = false;
    setDisplaced(false);
    const ws = wsRef.current;
    const room = roomRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !room) return;
    const token = readToken(room);
    if (!token) return;
    sendResume(ws, room, token);
  }, [sendResume]);

  return { ...state, displaced, send, takeOver };
}
