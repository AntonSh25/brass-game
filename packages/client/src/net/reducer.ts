import type { PlayerView } from '@brass/engine';
import type { SeatInfo, ServerMsg } from '@brass/server/src/protocol';

export interface PresenceEntry {
  pointer: [number, number, number] | null;
  hover: string | null;
}

export interface ConnState {
  status: 'connecting' | 'open' | 'closed';
  room?: string;
  me?: string;
  seats: SeatInfo[];
  started: boolean;
  view?: PlayerView;
  error?: string;
  /** Счётчик полученных `error`-сообщений (M1) — растёт на каждое, даже если
   * `reason` дословно совпал с предыдущим, чтобы тосты/эффекты, завязанные на
   * него как на dependency, перезапускались и в этом случае (`Object.is`
   * двух одинаковых строк не увидел бы изменения). */
  errorSeq: number;
  /** Может ли этот игрок отменить свой последний ход (из последнего `view`). */
  canUndo: boolean;
  /** Кто последним отменил ход и счётчик таких сообщений (для уведомления). */
  undoneBy?: string;
  undoneSeq: number;
}

export const initialConnState: ConnState = {
  status: 'connecting',
  seats: [],
  started: false,
  errorSeq: 0,
  canUndo: false,
  undoneSeq: 0,
};

/**
 * Чистый редьюсер: применяет одно серверное сообщение к состоянию соединения.
 *
 * `presence` сюда не попадает — оно живёт в отдельном `PresenceStore` (см.
 * presenceStore.ts, I4) и обрабатывается в `useConnection` до вызова `reduce`
 * именно для того, чтобы НЕ создавать новый `ConnState` (и не ре-рендерить
 * всё дерево) на каждое сообщение о курсоре соперника.
 *
 * Журнал ходов (M2) больше не копится тут отдельно (`log`/`lastEvents`) — он
 * читается из `view.log` (полная история partии, приходит с сервера в самом
 * `PlayerView`), так что переживает F5 без какого-либо клиентского состояния.
 */
export function reduce(state: ConnState, msg: ServerMsg): ConnState {
  switch (msg.t) {
    case 'joined':
      return { ...state, room: msg.room, me: msg.me };
    case 'lobby':
      return { ...state, room: msg.room, seats: msg.seats, started: msg.started };
    case 'view':
      return { ...state, view: msg.view, seats: msg.seats, started: true, canUndo: msg.canUndo ?? false };
    case 'undone':
      return { ...state, undoneBy: msg.by, undoneSeq: state.undoneSeq + 1 };
    case 'error':
      return { ...state, error: msg.reason, errorSeq: state.errorSeq + 1 };
    default:
      return state;
  }
}
