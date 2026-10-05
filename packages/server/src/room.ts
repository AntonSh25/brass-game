import { randomBytes } from 'node:crypto';
import { apply, createGame, validate, viewFor as engineViewFor } from '@brass/engine';
import type { Action, GameEvent, GameState, PlayerId, PlayerView } from '@brass/engine';
import type { PlayerColor, SeatInfo } from './protocol';

const DEFAULT_COLORS: PlayerColor[] = ['red', 'blue', 'purple', 'yellow'];

interface Seat {
  id: PlayerId;
  name: string;
  token: string;
  color: PlayerColor;
  connected: boolean;
}

export type HandleActionResult = { ok: true; events: GameEvent[] } | { ok: false; reason: string };
export type SimpleResult = { ok: true } | { ok: false; reason: string };

/** Колода (скрытая информация) не изменилась: ни одна карта не взята, порядок тот же. */
function sameDeck(a: GameState, b: GameState): boolean {
  return a.deck.length === b.deck.length && a.deck.every((c, i) => c.id === b.deck[i]!.id);
}

/** Комната партии: посадка игроков, старт, ходы. Без сети — тестируется напрямую. */
export class Room {
  readonly code: string;
  private readonly seed: number;
  private seats_: Seat[] = [];
  private state: GameState | null = null;
  /**
   * Снимок для отмены: состояние до последнего хода и кто его сделал. Любой
   * следующий ход перезаписывает снимок — поэтому отменить можно только свой
   * последний ход и только пока после него никто не сходил. Ход, после
   * которого из скрытой колоды взяты карты (добор в конце очереди,
   * перемешивание в начале эпохи ж/д), не отменяется: игрок уже видел, что
   * придёт из колоды, и отмена дала бы ему это знание бесплатно.
   */
  private lastMove: { player: PlayerId; before: GameState } | null = null;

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
    // M6 (final-fix-brief.md): имя обрезается по краям и должно уложиться в
    // 1..24 символов — иначе пустые/пробельные или чрезмерно длинные имена
    // ломают вёрстку лобби/HUD (Players.tsx, Log.tsx и т.п.).
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 24) {
      throw new Error('Имя: от 1 до 24 символов');
    }
    const id = `p${this.seats_.length}`;
    const token = randomBytes(12).toString('hex');
    const usedColors = new Set(this.seats_.map((s) => s.color));
    const color = DEFAULT_COLORS.find((c) => !usedColors.has(c)) ?? 'red';
    this.seats_.push({ id, name: trimmed, token, color, connected: true });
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
    try {
      const before = this.state;
      const { state, events } = apply(this.state, id, action);
      this.state = state;
      this.lastMove = sameDeck(before, state) ? { player: id, before } : null;
      return { ok: true, events };
    } catch (err) {
      // M6 (final-fix-brief.md): validate уже сочло действие легальным —
      // исключение из apply тут означает внутренний баг движка, а не ошибку
      // игрока. Наружу должно уйти русское generic-сообщение (никогда не
      // должен протечь сырой текст исключения), подробности — только в лог.
      console.error(`handleAction: apply() выбросил исключение для игрока ${id}, действие:`, action, err);
      return { ok: false, reason: 'Некорректный ход' };
    }
  }

  /** Может ли игрок `id` сейчас отменить свой последний ход. */
  canUndo(id: string): boolean {
    return this.lastMove !== null && this.lastMove.player === id && this.state?.phase === 'playing';
  }

  /** Отменить свой последний ход (см. `lastMove`). */
  undo(id: string): SimpleResult {
    if (!this.canUndo(id) || !this.lastMove) {
      return { ok: false, reason: 'Отменить можно только свой последний ход, пока после него никто не сходил' };
    }
    this.state = this.lastMove.before;
    this.lastMove = null;
    return { ok: true };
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
