import type {
  BeerSource,
  CoalSource,
  GameEvent,
  GameState,
  IronSource,
  NodeId,
  PlayerId,
  SlotId,
  ValidationResult,
} from './types';
import { connectedToAnyMerchant, distances } from './graph';
import { locationOf } from './data/board';
import { tileDef } from './data/industries';
import { coalBuyCost, ironBuyCost } from './data/tracks';

// Источники угля/железа/пива и их расход.
// RULES p.10 "Ресурсы": уголь берётся из связанной шахты, ближайшей к месту
// действия (при равном расстоянии — выбор игрока); рынок угля доступен
// только когда связанного угля не осталось И есть связь с торговцем.
// Железо покупается на любом заводе на поле без требования связи; рынок
// железа доступен только когда железа на поле не осталось вовсе.

/** Жетон опустел → переворачивается, владелец получает доход (шаги по шкале, максимум 99). */
export function flipTile(state: GameState, slot: SlotId): { state: GameState; events: GameEvent[] } {
  const tile = state.tiles[slot];
  if (!tile) return { state, events: [] };
  const def = tileDef(tile.industry, tile.level);
  const newTiles = { ...state.tiles, [slot]: { ...tile, flipped: true } };
  const newPlayers = state.players.map((p) =>
    p.id === tile.owner ? { ...p, incomePos: Math.min(99, p.incomePos + def.income) } : p,
  );
  const events: GameEvent[] = [
    { type: 'tile-flipped', slot },
    { type: 'income', player: tile.owner, amount: def.income },
  ];
  return { state: { ...state, tiles: newTiles, players: newPlayers }, events };
}

/**
 * Проверяет список источников угля: длина должна равняться `need`; кубы
 * берутся из связанных шахт в порядке неубывания расстояния до `at` (при
 * равном расстоянии — выбор игрока свободен); рынок — только когда весь
 * связанный уголь на поле исчерпан перечисленными источниками и `at` связан
 * хотя бы с одним торговцем, участвующим в партии.
 */
export function validateCoal(state: GameState, at: NodeId[], sources: CoalSource[], need: number): ValidationResult {
  if (sources.length !== need) {
    return { ok: false, reason: `нужно указать ${need} источник(ов) угля, указано ${sources.length}` };
  }
  const dist = distances(state, at);
  const remaining = new Map<SlotId, number>();
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry === 'coal' && t.resources > 0 && dist.has(locationOf(slot))) {
      remaining.set(slot, t.resources);
    }
  }
  const minRemainingDistance = (): number => {
    let min = Infinity;
    for (const [slot, left] of remaining) {
      if (left > 0) {
        const d = dist.get(locationOf(slot))!;
        if (d < min) min = d;
      }
    }
    return min;
  };
  for (const src of sources) {
    if (src.kind === 'tile') {
      const tile = state.tiles[src.slot];
      if (!tile || tile.industry !== 'coal') {
        return { ok: false, reason: `в слоте ${src.slot} нет угольной шахты` };
      }
      if (!dist.has(locationOf(src.slot))) {
        return { ok: false, reason: `шахта ${src.slot} не связана с местом действия` };
      }
      const left = remaining.get(src.slot) ?? 0;
      if (left <= 0) {
        return { ok: false, reason: `в шахте ${src.slot} не осталось угля` };
      }
      const d = dist.get(locationOf(src.slot))!;
      const min = minRemainingDistance();
      if (d > min) {
        return { ok: false, reason: 'уголь нужно брать из ближайшей связанной шахты первым' };
      }
      remaining.set(src.slot, left - 1);
    } else {
      const anyConnectedCoalLeft = [...remaining.values()].some((left) => left > 0);
      if (anyConnectedCoalLeft) {
        return { ok: false, reason: 'на поле остался связанный уголь — рынок использовать нельзя' };
      }
      if (!connectedToAnyMerchant(state, at)) {
        return { ok: false, reason: 'нет связи с торговцем — уголь с рынка недоступен' };
      }
    }
  }
  return { ok: true };
}

/**
 * Проверяет список источников железа: связь не требуется — подходит любой
 * железный завод на поле с кубами; рынок — только когда железа на поле не
 * осталось вовсе.
 */
export function validateIron(state: GameState, sources: IronSource[], need: number): ValidationResult {
  if (sources.length !== need) {
    return { ok: false, reason: `нужно указать ${need} источник(ов) железа, указано ${sources.length}` };
  }
  const remaining = new Map<SlotId, number>();
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry === 'iron' && t.resources > 0) remaining.set(slot, t.resources);
  }
  for (const src of sources) {
    if (src.kind === 'tile') {
      const tile = state.tiles[src.slot];
      if (!tile || tile.industry !== 'iron') {
        return { ok: false, reason: `в слоте ${src.slot} нет железного завода` };
      }
      const left = remaining.get(src.slot) ?? 0;
      if (left <= 0) {
        return { ok: false, reason: `на заводе ${src.slot} не осталось железа` };
      }
      remaining.set(src.slot, left - 1);
    } else {
      const anyIronLeft = [...remaining.values()].some((left) => left > 0);
      if (anyIronLeft) {
        return { ok: false, reason: 'на поле осталось железо — рынок использовать нельзя' };
      }
    }
  }
  return { ok: true };
}

/** Снимает уголь с жетонов/покупает с рынка (по одному, чтобы цена рынка пересчитывалась после каждой покупки). */
export function consumeCoal(state: GameState, sources: CoalSource[]): { state: GameState; cost: number; events: GameEvent[] } {
  let cur = state;
  let cost = 0;
  const events: GameEvent[] = [];
  for (const src of sources) {
    if (src.kind === 'tile') {
      const tile = cur.tiles[src.slot];
      if (!tile) continue;
      const resources = tile.resources - 1;
      cur = { ...cur, tiles: { ...cur.tiles, [src.slot]: { ...tile, resources } } };
      events.push({ type: 'resource-moved', resource: 'coal', from: src.slot, to: 'action', count: 1 });
      if (resources <= 0) {
        const flip = flipTile(cur, src.slot);
        cur = flip.state;
        events.push(...flip.events);
      }
    } else {
      const before = cur.coalMarket;
      cost += coalBuyCost(before, 1);
      cur = { ...cur, coalMarket: Math.max(0, before - 1) };
      events.push({ type: 'resource-moved', resource: 'coal', from: 'market', to: 'action', count: 1 });
    }
  }
  return { state: cur, cost, events };
}

/** Снимает железо с жетонов/покупает с рынка (по одному, аналогично consumeCoal). */
export function consumeIron(state: GameState, sources: IronSource[]): { state: GameState; cost: number; events: GameEvent[] } {
  let cur = state;
  let cost = 0;
  const events: GameEvent[] = [];
  for (const src of sources) {
    if (src.kind === 'tile') {
      const tile = cur.tiles[src.slot];
      if (!tile) continue;
      const resources = tile.resources - 1;
      cur = { ...cur, tiles: { ...cur.tiles, [src.slot]: { ...tile, resources } } };
      events.push({ type: 'resource-moved', resource: 'iron', from: src.slot, to: 'action', count: 1 });
      if (resources <= 0) {
        const flip = flipTile(cur, src.slot);
        cur = flip.state;
        events.push(...flip.events);
      }
    } else {
      const before = cur.ironMarket;
      cost += ironBuyCost(before, 1);
      cur = { ...cur, ironMarket: Math.max(0, before - 1) };
      events.push({ type: 'resource-moved', resource: 'iron', from: 'market', to: 'action', count: 1 });
    }
  }
  return { state: cur, cost, events };
}

/**
 * Слоты с непустыми пивоварнями, доступные `player` для продажи из мест `at`:
 * свои — где угодно на поле, чужие — только если связаны (по построенным
 * связям любых игроков) с `at`.
 */
export function beerOptions(state: GameState, player: PlayerId, at: NodeId[]): SlotId[] {
  const dist = distances(state, at);
  const result: SlotId[] = [];
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry !== 'brewery' || t.resources <= 0) continue;
    if (t.owner === player || dist.has(locationOf(slot))) result.push(slot);
  }
  return result.sort();
}

/** Тратит бочки: у жетонов — списывает куб (переворот при опустошении), у торговцев — гасит beer у слота. */
export function consumeBeer(state: GameState, sources: BeerSource[]): { state: GameState; events: GameEvent[] } {
  let cur = state;
  const events: GameEvent[] = [];
  for (const src of sources) {
    if (src.kind === 'tile') {
      const tile = cur.tiles[src.slot];
      if (!tile) continue;
      const resources = tile.resources - 1;
      cur = { ...cur, tiles: { ...cur.tiles, [src.slot]: { ...tile, resources } } };
      events.push({ type: 'resource-moved', resource: 'beer', from: src.slot, to: 'action', count: 1 });
      if (resources <= 0) {
        const flip = flipTile(cur, src.slot);
        cur = flip.state;
        events.push(...flip.events);
      }
    } else {
      const slots = cur.merchants[src.merchant];
      if (!slots || !slots[src.index]) continue;
      const newSlots = slots.map((s, i) => (i === src.index ? { ...s, beer: false } : s));
      cur = { ...cur, merchants: { ...cur.merchants, [src.merchant]: newSlots } };
      events.push({
        type: 'resource-moved',
        resource: 'beer',
        from: `${src.merchant}-${src.index}`,
        to: 'action',
        count: 1,
      });
    }
  }
  return { state: cur, events };
}
