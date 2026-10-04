import { legalActions } from '@brass/engine';
import type { Action, GameState, PlayerView } from '@brass/engine';
import { WebSocket } from 'ws';
import type { ClientMsg, ServerMsg } from './protocol';

// Бот для разработки и тестов: играет случайными легальными ходами.
// Используется `scripts/bots.ts` (партия с ботами для ручной проверки) и
// test/fullgame.test.ts (полная партия через настоящий сервер). Сервер сам
// бота не запускает.

/** Детерминированный ГСЧ (mulberry32) — чтобы партии ботов воспроизводились. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Веса типов хода: бот в основном строит и прокладывает сеть, чтобы партия была похожа на настоящую. */
const WEIGHTS: Record<Action['type'], number> = {
  build: 6,
  network: 4,
  sell: 4,
  develop: 1,
  scout: 0.2,
  loan: 0.3,
  pass: 0.1,
};

/** Денег меньше этого — заём допустим даже при наличии других ходов. */
const LOAN_MONEY_THRESHOLD = 8;

/**
 * Случайный легальный ход за `view.me` (`null` — не его ход): сначала
 * выбирается тип хода по весам `WEIGHTS` среди доступных, затем случайный
 * вариант этого типа. Заём — только когда денег мало или больше ничего нет.
 */
export function chooseAction(view: PlayerView, rand: () => number): Action | null {
  const actions = legalActions(view as unknown as GameState, view.me);
  if (actions.length === 0) return null;
  const money = view.players.find((p) => p.id === view.me)?.money ?? 0;
  const byType = new Map<Action['type'], Action[]>();
  for (const a of actions) {
    if (a.type === 'loan' && money >= LOAN_MONEY_THRESHOLD && actions.some((x) => x.type !== 'loan' && x.type !== 'pass')) {
      continue;
    }
    byType.set(a.type, [...(byType.get(a.type) ?? []), a]);
  }
  const types = [...byType.keys()];
  const total = types.reduce((sum, t) => sum + WEIGHTS[t], 0);
  let r = rand() * total;
  let type = types[types.length - 1]!;
  for (const t of types) {
    r -= WEIGHTS[t];
    if (r < 0) {
      type = t;
      break;
    }
  }
  const pool = byType.get(type)!;
  return pool[Math.floor(rand() * pool.length)]!;
}

export interface BotOptions {
  url: string;
  name: string;
  seed: number;
  /** Пауза перед ходом, мс (для глаз человека за столом; в тестах — 0). */
  delayMs?: number;
  /** Остановиться после стольких своих ходов (по умолчанию — играть до конца). */
  maxMoves?: number;
}

/** Бот-клиент по WebSocket-протоколу сервера. */
export class BotClient {
  readonly errors: string[] = [];
  me = '';
  room = '';
  token = '';
  lastView: PlayerView | null = null;
  moves = 0;
  private ws!: WebSocket;
  private rand: () => number;
  private lastTurnKey = '';
  private waiters: { t: ServerMsg['t']; resolve: (m: ServerMsg) => void }[] = [];
  private finishedResolve!: (view: PlayerView) => void;
  /** Разрешается последним `view` с `phase: 'finished'`. */
  readonly finished: Promise<PlayerView>;

  constructor(private readonly opts: BotOptions) {
    this.opts = { ...opts };
    this.rand = seededRandom(opts.seed);
    this.finished = new Promise((resolve) => (this.finishedResolve = resolve));
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.opts.url);
      this.ws.on('message', (raw) => this.onMessage(JSON.parse(raw.toString()) as ServerMsg));
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  send(msg: ClientMsg): void {
    this.ws.send(JSON.stringify(msg));
  }

  waitFor<T extends ServerMsg['t']>(t: T): Promise<Extract<ServerMsg, { t: T }>> {
    return new Promise((resolve) => this.waiters.push({ t, resolve: resolve as (m: ServerMsg) => void }));
  }

  async create(): Promise<void> {
    const joined = this.waitFor('joined');
    this.send({ t: 'create', name: this.opts.name });
    this.remember(await joined);
  }

  async join(room: string): Promise<void> {
    const joined = this.waitFor('joined');
    this.send({ t: 'join', room, name: this.opts.name });
    this.remember(await joined);
  }

  close(): void {
    this.ws.close();
  }

  /** Пауза перед ходом, мс — например, чтобы человек успевал следить за ходами ботов. */
  setDelay(ms: number): void {
    this.opts.delayMs = ms;
  }

  private remember(j: Extract<ServerMsg, { t: 'joined' }>): void {
    this.me = j.me;
    this.room = j.room;
    this.token = j.token;
  }

  private onMessage(msg: ServerMsg): void {
    const i = this.waiters.findIndex((w) => w.t === msg.t);
    if (i >= 0) this.waiters.splice(i, 1)[0]!.resolve(msg);
    if (msg.t === 'error') this.errors.push(msg.reason);
    if (msg.t === 'view') this.onView(msg.view);
  }

  private onView(view: PlayerView): void {
    this.lastView = view;
    if (view.phase === 'finished') {
      this.finishedResolve(view);
      return;
    }
    if (view.turnOrder[view.turnIndex] !== view.me) return;
    if (this.opts.maxMoves !== undefined && this.moves >= this.opts.maxMoves) return;
    // Сервер шлёт `view` и на подключения/отключения — ход на одно и то же
    // состояние отправляем один раз.
    const key = `${view.log.length}:${view.round}:${view.turnIndex}:${view.actionsLeft}`;
    if (key === this.lastTurnKey) return;
    this.lastTurnKey = key;
    const action = chooseAction(view, this.rand);
    if (!action) return;
    this.moves++;
    const go = (): void => this.send({ t: 'action', action });
    if (this.opts.delayMs) setTimeout(go, this.opts.delayMs);
    else go();
  }
}
