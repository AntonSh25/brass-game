import type { Action, GameEvent, PlayerView } from '@brass/engine';

export type PlayerColor = 'red' | 'blue' | 'purple' | 'yellow';

export interface SeatInfo {
  id: string;
  name: string;
  color: PlayerColor;
  connected: boolean;
  host: boolean;
  /** Место занимает бот сервера. */
  bot?: boolean;
}

export type ClientMsg =
  | { t: 'create'; name: string } // создать комнату и сесть
  | { t: 'join'; room: string; name: string } // сесть в комнату (до старта)
  | { t: 'resume'; room: string; token: string } // переподключение
  | { t: 'color'; color: PlayerColor }
  | { t: 'start' } // только хост, 2–4 игрока
  | { t: 'action'; action: Action }
  | { t: 'addBot' } // только хост, до старта
  | { t: 'removeBot'; id: string } // только хост, до старта
  | { t: 'undo' } // отменить свой последний ход, пока после него никто не сходил
  | { t: 'presence'; pointer: [number, number, number] | null; hover: string | null };

export type ServerMsg =
  | { t: 'joined'; room: string; token: string; me: string } // токен сохранить в localStorage
  | { t: 'lobby'; room: string; seats: SeatInfo[]; started: boolean }
  | { t: 'view'; view: PlayerView; seats: SeatInfo[]; canUndo?: boolean } // canUndo — может ли получатель отменить свой последний ход
  | { t: 'undone'; by: string } // игрок `by` отменил свой последний ход
  | { t: 'events'; events: GameEvent[] }
  | { t: 'presence'; from: string; pointer: [number, number, number] | null; hover: string | null }
  | { t: 'error'; reason: string };
