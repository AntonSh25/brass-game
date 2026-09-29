import type { GameEvent, PlayerView } from '@brass/engine';
import type { SeatInfo, ServerMsg } from '@brass/server/src/protocol';

const LOG_LIMIT = 200;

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
  lastEvents: GameEvent[];
  log: GameEvent[];
  presence: Record<string, PresenceEntry>;
  error?: string;
}

export const initialConnState: ConnState = {
  status: 'connecting',
  seats: [],
  started: false,
  lastEvents: [],
  log: [],
  presence: {},
};

/** Чистый редьюсер: применяет одно серверное сообщение к состоянию соединения. */
export function reduce(state: ConnState, msg: ServerMsg): ConnState {
  switch (msg.t) {
    case 'joined':
      return { ...state, room: msg.room, me: msg.me };
    case 'lobby':
      return { ...state, room: msg.room, seats: msg.seats, started: msg.started };
    case 'view':
      return { ...state, view: msg.view, seats: msg.seats, started: true };
    case 'events': {
      const log = [...state.log, ...msg.events].slice(-LOG_LIMIT);
      return { ...state, lastEvents: msg.events, log };
    }
    case 'presence':
      return {
        ...state,
        presence: { ...state.presence, [msg.from]: { pointer: msg.pointer, hover: msg.hover } },
      };
    case 'error':
      return { ...state, error: msg.reason };
    default:
      return state;
  }
}
