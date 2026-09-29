import { randomBytes } from 'node:crypto';
import { apply, createGame, validate, viewFor as engineViewFor } from '@brass/engine';
import type { Action, GameEvent, GameState, PlayerId, PlayerView } from '@brass/engine';
import type { PlayerColor, SeatInfo } from './protocol';

const DEFAULT_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

interface Seat {
  id: PlayerId;
  name: string;
  token: string;
  color: PlayerColor;
  connected: boolean;
}

export type HandleActionResult = { ok: true; events: GameEvent[] } | { ok: false; reason: string };
export type SimpleResult = { ok: true } | { ok: false; reason: string };

/** Комната партии: посадка игроков, старт, ходы. Без сети — тестируется напрямую. */
export class Room {
  readonly code: string;
  private readonly seed: number;
  private seats_: Seat[] = [];
  private state: GameState | null = null;

  constructor(code: string, seed: number) {
    this.code = code;
    this.seed = seed;
  }

  get started(): boolean {
    return this.state !== null;
  }

  addPlayer(name: string): { id: string; token: string } {
    if (this.started) {
      throw new Error('Игра уже началась');
    }
    if (this.seats_.length >= 4) {
      throw new Error('Комната уже заполнена (максимум 4 игрока)');
    }
    const id = `p${this.seats_.length}`;
    const token = randomBytes(12).toString('hex');
    const usedColors = new Set(this.seats_.map((s) => s.color));
    const color = DEFAULT_COLORS.find((c) => !usedColors.has(c)) ?? 'red';
    this.seats_.push({ id, name, token, color, connected: true });
    return { id, token };
  }

  resume(token: string): string | null {
    const seat = this.seats_.find((s) => s.token === token);
    return seat ? seat.id : null;
  }

  setColor(id: string, color: PlayerColor): SimpleResult {
    if (this.started) return { ok: false, reason: 'Игра уже началась' };
    const seat = this.seats_.find((s) => s.id === id);
    if (!seat) return { ok: false, reason: 'игрок не найден' };
    const taken = this.seats_.some((s) => s.id !== id && s.color === color);
    if (taken) return { ok: false, reason: 'этот цвет уже занят' };
    seat.color = color;
    return { ok: true };
  }

  setConnected(id: string, connected: boolean): void {
    const seat = this.seats_.find((s) => s.id === id);
    if (seat) seat.connected = connected;
  }

  start(byId: string): SimpleResult {
    if (this.started) return { ok: false, reason: 'игра уже началась' };
    const host = this.seats_[0];
    if (!host || host.id !== byId) return { ok: false, reason: 'только хост может начать игру' };
    if (this.seats_.length < 2 || this.seats_.length > 4) {
      return { ok: false, reason: 'нужно от 2 до 4 игроков' };
    }
    const ids = this.seats_.map((s) => s.id);
    this.state = createGame(ids, this.seed);
    return { ok: true };
  }

  handleAction(id: string, action: Action): HandleActionResult {
    if (!this.state) return { ok: false, reason: 'игра ещё не началась' };
    const check = validate(this.state, id, action);
    if (!check.ok) return { ok: false, reason: check.reason };
    const { state, events } = apply(this.state, id, action);
    this.state = state;
    return { ok: true, events };
  }

  viewFor(id: string): PlayerView | null {
    if (!this.state) return null;
    return engineViewFor(this.state, id);
  }

  seats(): SeatInfo[] {
    return this.seats_.map((s, i) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      connected: s.connected,
      host: i === 0,
    }));
  }
}
