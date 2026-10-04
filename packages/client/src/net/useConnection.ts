import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, ServerMsg } from '@brass/server/src/protocol';
import { createPresenceStore, type PresenceStore } from './presenceStore';
import { initialConnState, reduce, type ConnState } from './reducer';
import { classifyError, resolveInitialSession, shouldAutoResume, type StoredSession } from './sessionPolicy';

const RECONNECT_DELAY_MS = 2000;
/** Ключ `sessionStorage` — сессия ЭТОЙ вкладки (см. sessionPolicy.ts StoredSession). */
const SESSION_KEY = 'brass:session';

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

function readSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as StoredSession).room === 'string' &&
      typeof (parsed as StoredSession).token === 'string'
    ) {
      return parsed as StoredSession;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSession(session: StoredSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // sessionStorage недоступен (приватный режим и т.п.) — резюме в этой
    // вкладке после перезагрузки просто не сработает.
  }
}

function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // недоступен — и удалять нечего.
  }
}

/** Комната из ?room=CODE — читается один раз при первом рендере. */
function roomFromQuery(): string | undefined {
  try {
    return new URLSearchParams(location.search).get('room') ?? undefined;
  } catch {
    return undefined;
  }
}

/** Обновляет URL на `?room=CODE` без перезагрузки/записи в историю переходов. */
function setRoomInUrl(room: string): void {
  try {
    history.replaceState(null, '', `?room=${room}`);
  } catch {
    // History API недоступен — не критично, просто URL не обновится.
  }
}

export interface UseConnection extends ConnState {
  /** Эту вкладку вытеснила другая (та же учётка сидит в комнате из другого места). */
  displaced: boolean;
  /** Присутствие соперников (курсор/наведение) — отдельное внешнее хранилище, см. presenceStore.ts (I4). */
  presence: PresenceStore;
  send(msg: ClientMsg): void;
  /** Явно забрать место обратно после вытеснения — шлёт `resume` этим сокетом. */
  takeOver(): void;
}

/**
 * Держит одно WebSocket-соединение с сервером Brass, переигрывая серверные
 * сообщения через чистый редьюсер `reduce`. При обрыве соединения — авто-
 * переподключение раз в 2с; если для отслеживаемой комнаты сохранена сессия
 * (см. sessionPolicy.ts) и вкладку не вытеснили — при (пере)подключении сразу
 * шлётся `resume` (решение принимает чистая `shouldAutoResume`).
 *
 * Сессия — {room, token} — живёт в `sessionStorage` ЭТОЙ вкладки (ключ
 * `brass:session`, см. `resolveInitialSession`/`StoredSession` в
 * sessionPolicy.ts): она переживает F5 (в отличие от одного лишь React-стейта),
 * но не шарится между вкладками одного источника (в отличие от
 * `localStorage`, на котором раньше была устроена эта схема) — иначе ссылка-
 * приглашение, открытая в новой вкладке того же браузера, где уже сидит хост,
 * тут же резюмировала бы место хоста в новой вкладке (final-fix-brief.md,
 * C1+I2). При первой загрузке сохранённая сессия важнее `?room=` в URL.
 *
 * Если эту вкладку вытеснили (сервер прислал DISPLACED_REASON), авто-resume
 * подавляется до явного `takeOver()` — сессия при этом НЕ трогается: он
 * работает поверх последнего известного room/token этой вкладки. Если же наш
 * собственный `resume` не удался (ошибка пришла в ответ именно на него,
 * например комната пропала), сессия удаляется и локальное состояние партии
 * сбрасывается — вкладка возвращается в лобби «свежего визита».
 */
export function useConnection(): UseConnection {
  const [state, setState] = useState<ConnState>(initialConnState);
  const [displaced, setDisplaced] = useState(false);
  const [initial] = useState(() => resolveInitialSession({ session: readSession(), urlRoom: roomFromQuery() }));
  const presenceRef = useRef<PresenceStore>();
  if (!presenceRef.current) presenceRef.current = createPresenceStore();
  const presence = presenceRef.current;

  const wsRef = useRef<WebSocket | null>(null);
  const roomRef = useRef<string | undefined>(initial.room);
  const tokenRef = useRef<string | undefined>(initial.token);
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
        const token = tokenRef.current;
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

        // presence не хранится в ConnState (см. presenceStore.ts, I4) —
        // обновляем отдельное хранилище и выходим, не трогая setState, чтобы
        // частые сообщения о курсоре соперника не ре-рендерили всё дерево.
        if (msg.t === 'presence') {
          presence.setEntry(msg.from, { pointer: msg.pointer, hover: msg.hover });
          return;
        }

        if (msg.t === 'joined') {
          pendingResumeRef.current = false;
          displacedRef.current = false;
          setDisplaced(false);
          roomRef.current = msg.room;
          tokenRef.current = msg.token;
          writeSession({ room: msg.room, token: msg.token });
          setRoomInUrl(msg.room);
        } else if (msg.t === 'error') {
          const outcome = classifyError(msg.reason, pendingResumeRef.current);
          pendingResumeRef.current = false;
          if (outcome === 'displaced') {
            displacedRef.current = true;
            setDisplaced(true);
          } else if (outcome === 'failed-resume') {
            roomRef.current = undefined;
            tokenRef.current = undefined;
            clearSession();
            // Неудавшееся резюме комнаты, которой больше нет (I3): сбрасываем
            // весь локальный вид партии — иначе `App` остался бы держать
            // старый `view`/`room` и не вернулся бы в лобби.
            setState(() => ({ ...initialConnState, status: 'open' }));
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
  }, [presence, sendResume]);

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
    const token = tokenRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !room || !token) return;
    sendResume(ws, room, token);
  }, [sendResume]);

  return { ...state, displaced, presence, send, takeOver };
}
