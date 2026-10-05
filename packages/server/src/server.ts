import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { createHttpHandler, hasAccess } from './http';
import { heartbeatTick } from './heartbeat';
import { RoomRegistry } from './rooms';
import { RoomStore } from './store';
import { chooseAction } from './bot';
import type { Room } from './room';
import type { ClientMsg, PlayerColor, ServerMsg } from './protocol';

const HEARTBEAT_MS = 15_000;

export interface StartServerOptions {
  /** Интервал heartbeat-тика (M4, final-fix-brief.md) — по умолчанию 15с; тесты передают меньшее значение. */
  heartbeatMs?: number;
  /** Каталог для сохранения партий (переживают перезапуск сервера). Без него — только память. */
  dataDir?: string;
  /** Пауза перед ходом бота, мс (по умолчанию 1200; тесты — 0). */
  botDelayMs?: number;
  /** «Боевой» режим: каталог собранного клиента — сервер раздаёт его сам (см. http.ts). */
  staticDir?: string;
  /** Ключ доступа для игры через интернет: без него не открываются ни страница, ни /ws. */
  accessKey?: string;
}

/** Максимальный размер одного сообщения WebSocket — ходы и presence укладываются в пару килобайт. */
const MAX_PAYLOAD = 64 * 1024;

const BOT_DELAY_MS = 1200;

interface ConnState {
  room: Room | null;
  playerId: string | null;
  /** `true`, если с прошлого heartbeat-тика пришёл `pong` (см. heartbeat.ts). */
  isAlive: boolean;
}

function send(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function sendError(ws: WebSocket, reason: string): void {
  send(ws, { t: 'error', reason });
}

const VALID_COLORS: readonly PlayerColor[] = ['red', 'blue', 'purple', 'yellow'];

function isPointerTuple(x: unknown): x is [number, number, number] {
  return Array.isArray(x) && x.length === 3 && x.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function isValidClientMsg(x: unknown): x is ClientMsg {
  if (typeof x !== 'object' || x === null) return false;
  const m = x as Record<string, unknown>;
  switch (m.t) {
    case 'create':
      return typeof m.name === 'string';
    case 'join':
      return typeof m.room === 'string' && typeof m.name === 'string';
    case 'resume':
      return typeof m.room === 'string' && typeof m.token === 'string';
    case 'color':
      return typeof m.color === 'string' && VALID_COLORS.includes(m.color as PlayerColor);
    case 'start':
    case 'undo':
    case 'addBot':
      return true;
    case 'removeBot':
      return typeof m.id === 'string';
    case 'action':
      return typeof m.action === 'object' && m.action !== null;
    case 'presence':
      return (
        (m.pointer === null || isPointerTuple(m.pointer)) &&
        (m.hover === null || typeof m.hover === 'string')
      );
    default:
      return false;
  }
}

/** Все подключения, сидящие в данной комнате (используется для широковещательных сообщений). */
function connectionsInRoom(conns: Map<WebSocket, ConnState>, room: Room): [WebSocket, ConnState][] {
  return [...conns.entries()].filter(([, c]) => c.room === room);
}

/**
 * Привязка места (seatId) к сокету, который им сейчас управляет — на комнату.
 * Нужна для переподключения из другой вкладки/устройства: последний сокет,
 * который сел/возобновил место, побеждает (last-connection-wins).
 */
type SeatSockets = Map<Room, Map<string, WebSocket>>;

function seatMapFor(seatSockets: SeatSockets, room: Room): Map<string, WebSocket> {
  let m = seatSockets.get(room);
  if (!m) {
    m = new Map();
    seatSockets.set(room, m);
  }
  return m;
}

/**
 * Если этот сокет сейчас управляет каким-то местом — освобождает его перед
 * тем, как сокет сядет/переподключится на другое место (в этой же или
 * другой комнате). Если местом уже завладел другой сокет (сокет был вытеснен
 * ранее), просто сбрасывает локальную привязку без повторного оповещения.
 */
function releaseCurrentSeat(conns: Map<WebSocket, ConnState>, seatSockets: SeatSockets, ws: WebSocket, state: ConnState): void {
  const { room, playerId } = state;
  if (!room || !playerId) return;
  const seatMap = seatMapFor(seatSockets, room);
  state.room = null;
  state.playerId = null;
  if (seatMap.get(playerId) === ws) {
    seatMap.delete(playerId);
    room.setConnected(playerId, false);
    broadcastLobbyOrView(conns, room);
  }
}

/**
 * Привязывает сокет к месту seatId в комнате. Если место уже занято другим
 * живым сокетом — тот сокет вытесняется (получает error и теряет привязку),
 * а место остаётся connected:true, т.к. новый сокет тут же его перенимает.
 */
function bindSeat(
  conns: Map<WebSocket, ConnState>,
  seatSockets: SeatSockets,
  ws: WebSocket,
  state: ConnState,
  room: Room,
  seatId: string,
): void {
  const seatMap = seatMapFor(seatSockets, room);
  const existingWs = seatMap.get(seatId);
  if (existingWs && existingWs !== ws && conns.has(existingWs)) {
    sendError(existingWs, 'Игра открыта в другой вкладке');
    const existingState = conns.get(existingWs)!;
    existingState.room = null;
    existingState.playerId = null;
  }
  seatMap.set(seatId, ws);
  state.room = room;
  state.playerId = seatId;
  room.setConnected(seatId, true);
}

function broadcastLobbyOrView(conns: Map<WebSocket, ConnState>, room: Room): void {
  if (!room.started) {
    const msg: ServerMsg = { t: 'lobby', room: room.code, seats: room.seats(), started: false };
    for (const [ws] of connectionsInRoom(conns, room)) send(ws, msg);
  } else {
    const seats = room.seats();
    for (const [ws, c] of connectionsInRoom(conns, room)) {
      if (!c.playerId) continue;
      const view = room.viewFor(c.playerId);
      if (!view) continue;
      send(ws, { t: 'view', view, seats, canUndo: room.canUndo(c.playerId) });
    }
  }
}

export function startServer(port: number, options: StartServerOptions = {}): { close(): Promise<void>; port: number } {
  const heartbeatMs = options.heartbeatMs ?? HEARTBEAT_MS;
  const botDelayMs = options.botDelayMs ?? BOT_DELAY_MS;
  const registry = new RoomRegistry();
  const store = options.dataDir ? new RoomStore(options.dataDir) : null;
  const httpServer = createServer(createHttpHandler({ staticDir: options.staticDir, accessKey: options.accessKey }));
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  httpServer.on('upgrade', (req, socket, head) => {
    // Сокет без обработчика 'error' (например, ECONNRESET) уронил бы процесс.
    socket.on('error', () => socket.destroy());
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (path !== '/ws' || !hasAccess(req, options.accessKey)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    } catch {
      // Битый адрес запроса (например, «GET http://[») — отказ, а не падение сервера.
      socket.destroy();
    }
  });
  httpServer.listen(port);
  const conns = new Map<WebSocket, ConnState>();
  const seatSockets: SeatSockets = new Map();
  const botTimers = new Map<Room, ReturnType<typeof setTimeout>>();

  function persist(room: Room): void {
    if (!store) return;
    try {
      store.save(room);
    } catch (err) {
      console.error(`не удалось сохранить комнату ${room.code}:`, err);
    }
  }

  /** После любого изменения комнаты: разослать состояние, сохранить, дать ход боту, если его очередь. */
  function afterChange(room: Room): void {
    broadcastLobbyOrView(conns, room);
    persist(room);
    scheduleBot(room);
  }

  /**
   * Ход бота через паузу. Один таймер на комнату: повторные изменения до
   * срабатывания не планируют второй ход (Review Focus 3). Бот не зависит от
   * соединений — ходит, даже если люди отключились.
   */
  function scheduleBot(room: Room): void {
    const current = room.currentPlayer();
    if (!current || !room.isBot(current) || botTimers.has(room)) return;
    const timer = setTimeout(() => {
      botTimers.delete(room);
      const id = room.currentPlayer();
      if (!id || !room.isBot(id)) return;
      const view = room.viewFor(id);
      const action = view ? chooseAction(view, Math.random) : null;
      if (!action) return;
      const result = room.handleAction(id, action);
      if (!result.ok) {
        console.warn(`бот ${id} в комнате ${room.code}: ход отклонён — ${result.reason}`);
        return;
      }
      const eventsMsg: ServerMsg = { t: 'events', events: result.events };
      for (const [peer] of connectionsInRoom(conns, room)) send(peer, eventsMsg);
      afterChange(room);
    }, botDelayMs);
    timer.unref?.();
    botTimers.set(room, timer);
  }

  if (store) {
    for (const room of store.loadAll()) {
      registry.add(room);
      scheduleBot(room);
    }
  }

  // M4 (final-fix-brief.md): раньше heartbeat только слал ping и никогда не
  // проверял, ответил ли сокет — "полумёртвые" соединения (TCP-уровень жив,
  // но клиент не отвечает, например сон ноутбука/потеря сети без FIN) висели
  // в conns/seatSockets вечно. Теперь каждый сокет несёт isAlive (see
  // ConnState), heartbeatTick — чистая функция, проверенная отдельно на
  // фейковых сокетах (test/heartbeat.test.ts).
  const heartbeat = setInterval(() => {
    heartbeatTick(
      Array.from(conns.entries()).map(([ws, state]) => ({
        get isAlive() {
          return state.isAlive;
        },
        set isAlive(value: boolean) {
          state.isAlive = value;
        },
        terminate: () => ws.terminate(),
        ping: () => ws.ping(),
      })),
    );
  }, heartbeatMs);
  // Не держать процесс живым только из-за heartbeat-таймера (актуально для tsx watch / тестов).
  heartbeat.unref?.();

  wss.on('connection', (ws) => {
    conns.set(ws, { room: null, playerId: null, isAlive: true });

    ws.on('pong', () => {
      const state = conns.get(ws);
      if (state) state.isAlive = true;
    });

    ws.on('message', (raw) => {
      const state = conns.get(ws);
      if (!state) return;

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        sendError(ws, 'некорректный JSON');
        return;
      }
      if (!isValidClientMsg(parsed)) {
        sendError(ws, 'некорректное сообщение');
        return;
      }
      const msg = parsed;

      try {
        switch (msg.t) {
          case 'create': {
            releaseCurrentSeat(conns, seatSockets, ws, state);
            const room = registry.create();
            const { id, token } = room.addPlayer(msg.name);
            bindSeat(conns, seatSockets, ws, state, room, id);
            send(ws, { t: 'joined', room: room.code, token, me: id });
            afterChange(room);
            break;
          }
          case 'join': {
            const room = registry.get(msg.room);
            if (!room) {
              sendError(ws, 'комната не найдена');
              return;
            }
            if (room.started) {
              sendError(ws, 'игра уже началась');
              return;
            }
            let seat: { id: string; token: string };
            try {
              seat = room.addPlayer(msg.name);
            } catch (err) {
              sendError(ws, err instanceof Error ? err.message : String(err));
              return;
            }
            releaseCurrentSeat(conns, seatSockets, ws, state);
            bindSeat(conns, seatSockets, ws, state, room, seat.id);
            send(ws, { t: 'joined', room: room.code, token: seat.token, me: seat.id });
            afterChange(room);
            break;
          }
          case 'resume': {
            const room = registry.get(msg.room);
            if (!room) {
              sendError(ws, 'комната не найдена');
              return;
            }
            const id = room.resume(msg.token);
            if (!id) {
              sendError(ws, 'неверный токен');
              return;
            }
            releaseCurrentSeat(conns, seatSockets, ws, state);
            bindSeat(conns, seatSockets, ws, state, room, id);
            send(ws, { t: 'joined', room: room.code, token: msg.token, me: id });
            afterChange(room);
            break;
          }
          case 'color': {
            if (!state.room || !state.playerId) {
              sendError(ws, 'вы не в комнате');
              return;
            }
            const result = state.room.setColor(state.playerId, msg.color);
            if (!result.ok) {
              sendError(ws, result.reason);
              return;
            }
            afterChange(state.room);
            break;
          }
          case 'start': {
            if (!state.room || !state.playerId) {
              sendError(ws, 'вы не в комнате');
              return;
            }
            const result = state.room.start(state.playerId);
            if (!result.ok) {
              sendError(ws, result.reason);
              return;
            }
            afterChange(state.room);
            break;
          }
          case 'action': {
            if (!state.room || !state.playerId) {
              sendError(ws, 'вы не в комнате');
              return;
            }
            const result = state.room.handleAction(state.playerId, msg.action);
            if (!result.ok) {
              sendError(ws, result.reason);
              return;
            }
            const room = state.room;
            const eventsMsg: ServerMsg = { t: 'events', events: result.events };
            for (const [peer] of connectionsInRoom(conns, room)) send(peer, eventsMsg);
            afterChange(room);
            break;
          }
          case 'addBot':
          case 'removeBot': {
            if (!state.room || !state.playerId) {
              sendError(ws, 'вы не в комнате');
              return;
            }
            const result =
              msg.t === 'addBot' ? state.room.addBot(state.playerId) : state.room.removeBot(state.playerId, msg.id);
            if (!result.ok) {
              sendError(ws, result.reason);
              return;
            }
            afterChange(state.room);
            break;
          }
          case 'undo': {
            if (!state.room || !state.playerId) {
              sendError(ws, 'вы не в комнате');
              return;
            }
            const result = state.room.undo(state.playerId);
            if (!result.ok) {
              sendError(ws, result.reason);
              return;
            }
            const room = state.room;
            const undoneMsg: ServerMsg = { t: 'undone', by: state.playerId };
            for (const [peer] of connectionsInRoom(conns, room)) send(peer, undoneMsg);
            afterChange(room);
            break;
          }
          case 'presence': {
            if (!state.room || !state.playerId) return;
            const room = state.room;
            const from = state.playerId;
            const out: ServerMsg = { t: 'presence', from, pointer: msg.pointer, hover: msg.hover };
            for (const [peer] of connectionsInRoom(conns, room)) {
              if (peer === ws) continue;
              send(peer, out);
            }
            break;
          }
        }
      } catch (err) {
        sendError(ws, err instanceof Error ? err.message : String(err));
      }
    });

    ws.on('close', () => {
      try {
        const state = conns.get(ws);
        conns.delete(ws);
        if (state?.room && state.playerId) {
          const room = state.room;
          const seatMap = seatSockets.get(room);
          // Отмечаем место отключённым, только если этот сокет всё ещё им
          // управляет — если место уже перехвачено другим сокетом (resume
          // из другой вкладки), закрытие старого сокета не должно гасить
          // connected для места.
          if (seatMap?.get(state.playerId) === ws) {
            seatMap.delete(state.playerId);
            room.setConnected(state.playerId, false);
            afterChange(room);
          }
        }
      } catch (err) {
        console.error('ошибка в обработчике close:', err);
      }
    });

    ws.on('error', () => {
      // 'close' сработает следом — там и происходит очистка.
    });
  });

  const addr = httpServer.address();
  const actualPort = typeof addr === 'object' && addr !== null ? addr.port : port;

  return {
    port: actualPort,
    close(): Promise<void> {
      clearInterval(heartbeat);
      for (const t of botTimers.values()) clearTimeout(t);
      botTimers.clear();
      return new Promise((resolve, reject) => {
        for (const ws of conns.keys()) ws.terminate();
        wss.close();
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
