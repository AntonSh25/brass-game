import type { Action, CardId, Industry, LinkId, PlayerView, Sale, SlotId } from '@brass/engine';
import {
  buildTargets,
  developChoices,
  isValid,
  networkFirstLinks,
  networkSecondLinks,
  sellTargets,
  type Mode,
  type NetworkAction,
} from './targets';

// Ход кликом: сборщик хода — чистый редьюсер `(state, event, ctx) → state`.
// Шаги: выбрать карту → (строительство по умолчанию | режим из ActionBar) →
// цель на поле / выбор в диалоге → подтверждение. Никаких побочных эффектов:
// отправку хода делает `useMoveBuilder`, взяв `draft` из шага `confirm`.

export type BuilderState =
  | { step: 'idle' }
  | { step: 'card'; card: CardId; mode: 'build' | 'network' }
  | { step: 'network-second'; card: CardId; first: NetworkAction; seconds: LinkId[] }
  | { step: 'develop'; card: CardId; selected: Industry[] }
  | { step: 'sell'; card: CardId; sales: Sale[] }
  | { step: 'scout'; cards: CardId[] }
  | { step: 'confirm'; options: Action[]; draft: Action; back: BuilderState; error?: string };

export type BuilderEvent =
  | { t: 'selectCard'; card: CardId }
  | { t: 'mode'; mode: Mode }
  | { t: 'clickSlot'; slot: SlotId }
  | { t: 'clickLink'; link: LinkId }
  | { t: 'addIndustry'; industry: Industry }
  | { t: 'removeIndustry'; industry: Industry }
  | { t: 'pickOption'; index: number }
  | { t: 'replaceDraft'; action: Action }
  | { t: 'done' }
  | { t: 'back' }
  /** Клик по полю мимо целей: закрывает подтверждение, но не снимает выбранную карту. */
  | { t: 'miss' }
  | { t: 'reset' };

export interface BuilderCtx {
  view: PlayerView;
  /** `legalActions` для `view.me` (пуст вне своего хода). */
  actions: Action[];
}

export interface BoardTargets {
  slots: SlotId[];
  links: LinkId[];
  selectedSlots: SlotId[];
  selectedLinks: LinkId[];
}

export const IDLE: BuilderState = { step: 'idle' };

const NO_TARGETS: BoardTargets = { slots: [], links: [], selectedSlots: [], selectedLinks: [] };

function withError(state: Extract<BuilderState, { step: 'confirm' }>, ctx: BuilderCtx): BuilderState {
  const r = isValid(ctx.view, state.draft);
  const next = { ...state };
  if (r.ok) delete next.error;
  else next.error = r.reason;
  return next;
}

function toConfirm(options: Action[], back: BuilderState, ctx: BuilderCtx): BuilderState {
  return withError({ step: 'confirm', options, draft: options[0]!, back }, ctx);
}

/** Карта, с которой идёт сборка (у разведки — первая из трёх). */
export function activeCard(state: BuilderState): CardId | null {
  switch (state.step) {
    case 'idle':
      return null;
    case 'scout':
      return state.cards[0] ?? null;
    case 'confirm':
      return activeCard(state.back);
    default:
      return state.card;
  }
}

/** Все карты, выбранные в руке (для подсветки в `Hand`). */
export function selectedCards(state: BuilderState): CardId[] {
  if (state.step === 'scout') return state.cards;
  if (state.step === 'confirm') {
    if (state.draft.type === 'scout') return [...state.draft.cards];
    return selectedCards(state.back);
  }
  const card = activeCard(state);
  return card ? [card] : [];
}

/** Активный режим `ActionBar` (для подсветки кнопки). */
export function activeMode(state: BuilderState): Mode | null {
  switch (state.step) {
    case 'idle':
      return null;
    case 'card':
      return state.mode;
    case 'network-second':
      return 'network';
    case 'develop':
      return 'develop';
    case 'sell':
      return 'sell';
    case 'scout':
      return 'scout';
    case 'confirm':
      return state.draft.type === 'pass' || state.draft.type === 'loan' ? state.draft.type : activeMode(state.back);
  }
}

function enterMode(card: CardId, mode: Mode, ctx: BuilderCtx): BuilderState {
  switch (mode) {
    case 'build':
    case 'network':
      return { step: 'card', card, mode };
    case 'develop':
      return { step: 'develop', card, selected: [] };
    case 'sell':
      return { step: 'sell', card, sales: [] };
    case 'scout':
      return { step: 'scout', cards: [card] };
    case 'loan':
    case 'pass':
      return toConfirm([{ type: mode, card }], { step: 'card', card, mode: 'build' }, ctx);
  }
}

function clickLink(state: BuilderState, link: LinkId, ctx: BuilderCtx): BuilderState {
  if (state.step === 'card' && state.mode === 'network') {
    const first = networkFirstLinks(ctx.view, ctx.actions, state.card).get(link);
    if (!first) return state;
    const seconds =
      ctx.view.era === 'rail' ? [...networkSecondLinks(ctx.view, ctx.actions, state.card, link).keys()] : [];
    if (seconds.length === 0) return toConfirm([first], state, ctx);
    return { step: 'network-second', card: state.card, first, seconds };
  }
  if (state.step === 'network-second') {
    if (!state.seconds.includes(link)) return state;
    const double = networkSecondLinks(ctx.view, ctx.actions, state.card, state.first.links[0]!).get(link);
    return double ? toConfirm([double], state, ctx) : state;
  }
  return state;
}

function clickSlot(state: BuilderState, slot: SlotId, ctx: BuilderCtx): BuilderState {
  if (state.step === 'card' && state.mode === 'build') {
    const options = buildTargets(ctx.actions, state.card).get(slot);
    return options ? toConfirm(options, state, ctx) : state;
  }
  if (state.step === 'sell') {
    const options = sellTargets(ctx.view, state.sales).get(slot);
    return options ? { ...state, sales: [...state.sales, options[0]!] } : state;
  }
  return state;
}

/** Равенство как мультимножеств (порядок не важен, повторы важны). */
function sameMultiset<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && containsMultiset(a, b);
}

function done(state: BuilderState, ctx: BuilderCtx): BuilderState {
  switch (state.step) {
    case 'network-second':
      return toConfirm([state.first], state, ctx);
    case 'develop': {
      if (state.selected.length === 0) return state;
      const choice = developChoices(ctx.view, ctx.actions, state.card).find((a) =>
        sameMultiset(a.industries, state.selected),
      );
      return choice ? toConfirm([choice], state, ctx) : state;
    }
    case 'sell':
      return state.sales.length > 0
        ? toConfirm([{ type: 'sell', card: state.card, sales: state.sales }], state, ctx)
        : state;
    case 'scout':
      return state.cards.length === 3
        ? toConfirm([{ type: 'scout', cards: [state.cards[0]!, state.cards[1]!, state.cards[2]!] }], state, ctx)
        : state;
    default:
      return state;
  }
}

function back(state: BuilderState): BuilderState {
  switch (state.step) {
    case 'idle':
    case 'card':
      return IDLE;
    case 'confirm':
      return state.back;
    case 'network-second':
      return { step: 'card', card: state.card, mode: 'network' };
    case 'sell':
      return state.sales.length > 0
        ? { ...state, sales: state.sales.slice(0, -1) }
        : { step: 'card', card: state.card, mode: 'build' };
    case 'develop':
      return { step: 'card', card: state.card, mode: 'build' };
    case 'scout':
      return { step: 'card', card: state.cards[0]!, mode: 'build' };
  }
}

function selectCard(state: BuilderState, card: CardId): BuilderState {
  if (state.step === 'scout') {
    if (state.cards.includes(card)) {
      const cards = state.cards.filter((c) => c !== card);
      return cards.length > 0 ? { step: 'scout', cards } : IDLE;
    }
    return state.cards.length < 3 ? { step: 'scout', cards: [...state.cards, card] } : state;
  }
  if (state.step === 'card' && state.card === card) return IDLE;
  return { step: 'card', card, mode: 'build' };
}

export function reduceBuilder(state: BuilderState, event: BuilderEvent, ctx: BuilderCtx): BuilderState {
  switch (event.t) {
    case 'reset':
      return IDLE;
    case 'back':
      return back(state);
    case 'miss':
      return state.step === 'confirm' ? state.back : state;
    case 'selectCard':
      return selectCard(state, event.card);
    case 'mode': {
      const card = activeCard(state);
      return card ? enterMode(card, event.mode, ctx) : state;
    }
    case 'clickSlot':
    case 'clickLink': {
      if (state.step === 'confirm') {
        // Клик по другой цели прямо из подтверждения — перевыбор цели.
        const retarget = reduceBuilder(state.back, event, ctx);
        return retarget === state.back ? state : retarget;
      }
      return event.t === 'clickSlot' ? clickSlot(state, event.slot, ctx) : clickLink(state, event.link, ctx);
    }
    case 'addIndustry':
      // Развить можно до двух жетонов, в т.ч. оба одной отрасли — поэтому
      // выбор — мультимножество, а не набор переключателей.
      if (state.step !== 'develop' || state.selected.length >= 2) return state;
      return { ...state, selected: [...state.selected, event.industry] };
    case 'removeIndustry': {
      if (state.step !== 'develop') return state;
      const i = state.selected.lastIndexOf(event.industry);
      return i < 0 ? state : { ...state, selected: state.selected.filter((_, j) => j !== i) };
    }
    case 'done':
      return done(state, ctx);
    case 'pickOption': {
      if (state.step !== 'confirm') return state;
      const draft = state.options[event.index];
      return draft ? withError({ ...state, draft }, ctx) : state;
    }
    case 'replaceDraft':
      return state.step === 'confirm' ? withError({ ...state, draft: event.action }, ctx) : state;
  }
}

function cardsInUse(state: BuilderState): CardId[] {
  if (state.step === 'confirm') return [...selectedCards(state), ...cardsInUse(state.back)];
  return selectedCards(state);
}

/**
 * Пересверка после нового `view`: вне своего хода или если выбранная карта
 * ушла из руки — сброс в idle; иначе состояние сохраняется (у подтверждения
 * пересчитывается ошибка — цены/ресурсы могли измениться).
 */
export function syncWithView(state: BuilderState, ctx: BuilderCtx): BuilderState {
  if (state.step === 'idle') return state;
  if (ctx.actions.length === 0) return IDLE;
  const hand = new Set(ctx.view.players.find((p) => p.id === ctx.view.me)?.hand?.map((c) => c.id) ?? []);
  if (!cardsInUse(state).every((c) => hand.has(c))) return IDLE;
  if (state.step === 'confirm') {
    const next = withError(state, ctx);
    return next.step === 'confirm' && next.error === state.error ? state : next;
  }
  return state;
}

function draftSelection(draft: Action): Pick<BoardTargets, 'selectedSlots' | 'selectedLinks'> {
  switch (draft.type) {
    case 'build':
      return { selectedSlots: [draft.slot], selectedLinks: [] };
    case 'network':
      return { selectedSlots: [], selectedLinks: [...draft.links] };
    case 'sell':
      return { selectedSlots: draft.sales.map((s) => s.slot), selectedLinks: [] };
    default:
      return { selectedSlots: [], selectedLinks: [] };
  }
}

/** Что подсвечивать на поле: доступные цели и уже выбранное. */
export function boardTargets(state: BuilderState, ctx: BuilderCtx): BoardTargets {
  switch (state.step) {
    case 'card':
      return state.mode === 'build'
        ? { ...NO_TARGETS, slots: [...buildTargets(ctx.actions, state.card).keys()] }
        : { ...NO_TARGETS, links: [...networkFirstLinks(ctx.view, ctx.actions, state.card).keys()] };
    case 'network-second':
      return { ...NO_TARGETS, links: state.seconds, selectedLinks: [...state.first.links] };
    case 'sell':
      return {
        ...NO_TARGETS,
        slots: [...sellTargets(ctx.view, state.sales).keys()],
        selectedSlots: state.sales.map((s) => s.slot),
      };
    case 'confirm':
      return { ...boardTargets(state.back, ctx), ...draftSelection(state.draft) };
    default:
      return NO_TARGETS;
  }
}

/** Можно ли в диалоге развития добавить ещё один жетон отрасли `industry` (есть вариант с таким набором). */
export function developAddable(state: BuilderState, ctx: BuilderCtx, industry: Industry): boolean {
  if (state.step !== 'develop' || state.selected.length >= 2) return false;
  const wanted = [...state.selected, industry];
  return developChoices(ctx.view, ctx.actions, state.card).some(
    (a) => a.industries.length >= wanted.length && containsMultiset(a.industries, wanted),
  );
}

function containsMultiset<T>(whole: readonly T[], part: readonly T[]): boolean {
  const rest = [...whole];
  return part.every((x) => {
    const i = rest.indexOf(x);
    if (i < 0) return false;
    rest.splice(i, 1);
    return true;
  });
}

/** Подсказка «что делать дальше» для текущего шага. */
export function stepHint(state: BuilderState): string {
  switch (state.step) {
    case 'idle':
      return 'Выберите карту в руке';
    case 'card':
      return state.mode === 'build'
        ? 'Кликните подсвеченный слот, чтобы строить, или выберите другое действие'
        : 'Кликните подсвеченную связь';
    case 'network-second':
      return 'Кликните вторую связь или нажмите «Готово»';
    case 'develop':
      return 'Выберите до двух жетонов для развития';
    case 'sell':
      return state.sales.length === 0
        ? 'Кликните свой жетон, чтобы продать'
        : 'Кликните ещё жетон или нажмите «Готово»';
    case 'scout':
      return state.cards.length === 3
        ? 'Три карты выбраны — нажмите «Готово»'
        : `Выберите ещё ${3 - state.cards.length} карт(ы) для сброса`;
    case 'confirm':
      return 'Проверьте ход и подтвердите';
  }
}
