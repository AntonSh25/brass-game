import { legalSales, validate } from '@brass/engine';
import type { Action, CardId, GameState, LinkId, PlayerView, Sale, SlotId, ValidationResult } from '@brass/engine';

// Ход кликом (план 3, часть 1): чистая логика «что подсвечивать и что
// доступно при выбранной карте». Базой служит `legalActions` — он даёт по
// одной канонической раскладке на цель, но для сети/развития/продажи всегда
// с `hand[0]`. Для этих действий карта — просто сбрасываемая, поэтому
// подменяем её на выбранную (`withCard`) и перепроверяем `validate`.

export type BuildAction = Extract<Action, { type: 'build' }>;
export type NetworkAction = Extract<Action, { type: 'network' }>;
export type DevelopAction = Extract<Action, { type: 'develop' }>;

/** Режимы кнопок `ActionBar` (+ строительство — режим по умолчанию после выбора карты). */
export type Mode = 'build' | 'network' | 'develop' | 'sell' | 'loan' | 'pass' | 'scout';

export const MODES: Mode[] = ['build', 'network', 'develop', 'sell', 'loan', 'pass', 'scout'];

export interface Availability {
  enabled: boolean;
  reason?: string;
}

/**
 * `PlayerView` → `GameState` для `legalActions`/`validate`/`legalSales`: они
 * читают только поля, присутствующие во view (см. engine/src/legal.ts), так
 * что приведение безопасно. Единственное место этой оговорки на клиенте.
 */
export function asState(view: PlayerView): GameState {
  return view as unknown as GameState;
}

export function isValid(view: PlayerView, action: Action): ValidationResult {
  return validate(asState(view), view.me, action);
}

/** То же действие, сыгранное картой `card` (у разведки три карты — не меняется). */
export function withCard<A extends Action>(action: A, card: CardId): A {
  if (action.type === 'scout') return action;
  return { ...action, card };
}

/** Слоты, где картой `card` можно строить, → варианты постройки на этом слоте (разные отрасли). */
export function buildTargets(actions: Action[], card: CardId): Map<SlotId, BuildAction[]> {
  const targets = new Map<SlotId, BuildAction[]>();
  for (const action of actions) {
    if (action.type !== 'build' || action.card !== card) continue;
    const list = targets.get(action.slot);
    if (list) list.push(action);
    else targets.set(action.slot, [action]);
  }
  return targets;
}

/** Одиночные связи, доступные с картой `card`, → готовый ход. */
export function networkFirstLinks(view: PlayerView, actions: Action[], card: CardId): Map<LinkId, NetworkAction> {
  const result = new Map<LinkId, NetworkAction>();
  for (const action of actions) {
    if (action.type !== 'network' || action.links.length !== 1) continue;
    const candidate = withCard(action, card);
    if (isValid(view, candidate).ok) result.set(action.links[0]!, candidate);
  }
  return result;
}

/** Вторые ж/д-связи к уже выбранной `first` (двойной ход) → готовый двойной ход. */
export function networkSecondLinks(
  view: PlayerView,
  actions: Action[],
  card: CardId,
  first: LinkId,
): Map<LinkId, NetworkAction> {
  const result = new Map<LinkId, NetworkAction>();
  for (const action of actions) {
    if (action.type !== 'network' || action.links.length !== 2 || !action.links.includes(first)) continue;
    const other = action.links[0] === first ? action.links[1]! : action.links[0]!;
    if (result.has(other)) continue;
    const candidate = withCard(action, card);
    if (isValid(view, candidate).ok) result.set(other, candidate);
  }
  return result;
}

/** Варианты развития (1 или 2 отрасли) с картой `card`. */
export function developChoices(view: PlayerView, actions: Action[], card: CardId): DevelopAction[] {
  const result: DevelopAction[] = [];
  for (const action of actions) {
    if (action.type !== 'develop') continue;
    const candidate = withCard(action, card);
    if (isValid(view, candidate).ok) result.push(candidate);
  }
  return result;
}

/** Жетоны, которые можно продать следующими после `sales`, → варианты продажи этого жетона (разные торговцы). */
export function sellTargets(view: PlayerView, sales: Sale[]): Map<SlotId, Sale[]> {
  const result = new Map<SlotId, Sale[]>();
  for (const sale of legalSales(asState(view), view.me, sales)) {
    const list = result.get(sale.slot);
    if (list) list.push(sale);
    else result.set(sale.slot, [sale]);
  }
  return result;
}

function myHand(view: PlayerView): CardId[] {
  return view.players.find((p) => p.id === view.me)?.hand?.map((c) => c.id) ?? [];
}

function fromValidation(r: ValidationResult): Availability {
  return r.ok ? { enabled: true } : { enabled: false, reason: r.reason };
}

/** Доступность каждого режима при выбранной карте; `actions` — `legalActions` (пуст вне своего хода). */
export function actionAvailability(view: PlayerView, actions: Action[], card: CardId): Record<Mode, Availability> {
  if (actions.length === 0) {
    const off: Availability = { enabled: false, reason: 'Сейчас не ваш ход' };
    return { build: off, network: off, develop: off, sell: off, loan: off, pass: off, scout: off };
  }

  const none = (reason: string): Availability => ({ enabled: false, reason });
  const others = myHand(view).filter((id) => id !== card);

  return {
    build: buildTargets(actions, card).size > 0 ? { enabled: true } : none('Этой картой сейчас негде строить'),
    network: networkFirstLinks(view, actions, card).size > 0 ? { enabled: true } : none('Нет доступных связей'),
    develop: developChoices(view, actions, card).length > 0 ? { enabled: true } : none('Нечего развивать'),
    sell: sellTargets(view, []).size > 0 ? { enabled: true } : none('Нечего продать'),
    loan: fromValidation(isValid(view, { type: 'loan', card })),
    pass: fromValidation(isValid(view, { type: 'pass', card })),
    scout:
      others.length < 2
        ? none('Для разведки нужно 3 карты в руке')
        : fromValidation(isValid(view, { type: 'scout', cards: [card, others[0]!, others[1]!] })),
  };
}
