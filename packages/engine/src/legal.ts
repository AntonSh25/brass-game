import type {
  Action,
  BeerSource,
  CoalSource,
  GameState,
  Industry,
  IronSource,
  LocationId,
  MerchantId,
  NodeId,
  PlayerId,
  PlayerState,
  Sale,
  SellableIndustry,
  SlotId,
} from './types';
import { validate } from './engine';
import { playerNetwork, connected, distances } from './graph';
import { beerOptions, consumeCoal } from './resources';
import { LINKS, LINKS_BY_ID, LOCATIONS, MERCHANTS, locationOf } from './data/board';
import { tileDef } from './data/industries';
import { nextTileLevel } from './actions/build';
import { processSales } from './actions/sell';

// legalActions(state, player): полный перечень допустимых действий текущего
// игрока — конечное множество с одной канонической раскладкой источников
// (уголь/железо/пиво) на каждую цель, чтобы UI/фаззер могли просто выбрать
// любое из них и оно гарантированно прошло бы validate(). Каждый кандидат
// прогоняется через validate — это и есть источник истины для корректности
// (см. Controller decision в task-13-brief.md), а генератор ниже — только
// перебор "разумных" целей/раскладок, дающий суперсет, который затем
// фильтруется.
//
// ВАЖНО: несмотря на тип параметра GameState, эта функция ЧИТАЕТ ТОЛЬКО
// поля, которые также присутствуют в PlayerView (tiles, links, merchants,
// coalMarket, ironMarket, turnOrder, turnIndex, actionsLeft, era, phase, и
// players[].{hand только для самого player'а через .find(...)===player}) —
// никогда state.deck, state.rng и никогда чужой .hand. Это осознанная
// дисциплина: в будущем 3D-клиент должен уметь вызывать legalActions на
// PlayerView, приведённом к GameState (deckCount/handCount не нужны для
// перечисления действий).

const ALL_INDUSTRIES: Industry[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];
const SELLABLE = new Set<SellableIndustry>(['cotton', 'manufacturer', 'pottery']);

/** Жадно набирает `need` источников угля возле `at`: ближайшие связанные шахты первыми, рынок — в конце. */
function coalSourcesGreedy(state: GameState, at: NodeId[], need: number): CoalSource[] {
  const dist = distances(state, at);
  const remaining = new Map<SlotId, number>();
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry === 'coal' && t.resources > 0 && dist.has(locationOf(slot))) {
      remaining.set(slot, t.resources);
    }
  }
  const sources: CoalSource[] = [];
  for (let i = 0; i < need; i++) {
    let bestSlot: SlotId | null = null;
    let bestDist = Infinity;
    for (const [slot, left] of remaining) {
      if (left <= 0) continue;
      const d = dist.get(locationOf(slot))!;
      if (d < bestDist || (d === bestDist && (bestSlot === null || slot < bestSlot))) {
        bestDist = d;
        bestSlot = slot;
      }
    }
    if (bestSlot !== null) {
      sources.push({ kind: 'tile', slot: bestSlot });
      remaining.set(bestSlot, remaining.get(bestSlot)! - 1);
    } else {
      sources.push({ kind: 'market' });
    }
  }
  return sources;
}

/** Жадно набирает `need` источников железа: любой завод на поле (по возрастанию id слота) первым, рынок — в конце. */
function ironSourcesGreedy(state: GameState, need: number): IronSource[] {
  const remaining = new Map<SlotId, number>();
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry === 'iron' && t.resources > 0) remaining.set(slot, t.resources);
  }
  const sources: IronSource[] = [];
  for (let i = 0; i < need; i++) {
    let bestSlot: SlotId | null = null;
    for (const [slot, left] of remaining) {
      if (left <= 0) continue;
      if (bestSlot === null || slot < bestSlot) bestSlot = slot;
    }
    if (bestSlot !== null) {
      sources.push({ kind: 'tile', slot: bestSlot });
      remaining.set(bestSlot, remaining.get(bestSlot)! - 1);
    } else {
      sources.push({ kind: 'market' });
    }
  }
  return sources;
}

/** Первый доступный (по алфавиту слота) жетон пивоварни, связанный с `at` (для 2-й ж/д связи — только жетон, не торговец). */
function beerTileSourceOf(state: GameState, player: PlayerId, at: NodeId[]): SlotId | null {
  const opts = beerOptions(state, player, at);
  return opts.length > 0 ? opts[0]! : null;
}

/** Каноническая раскладка пива для продажи: сперва бочка торговца этого слота (если есть), затем связанные пивоварни. */
function sellBeerSources(
  state: GameState,
  player: PlayerId,
  location: LocationId,
  merchant: MerchantId,
  merchantIndex: number,
  need: number,
): BeerSource[] | null {
  const sources: BeerSource[] = [];
  let left = need;
  const merchantSlot = state.merchants[merchant]?.[merchantIndex];
  if (left > 0 && merchantSlot?.beer) {
    sources.push({ kind: 'merchant', merchant, index: merchantIndex });
    left--;
  }
  if (left > 0) {
    const tileOpts = beerOptions(state, player, [location]);
    const remaining = new Map(tileOpts.map((slot) => [slot, state.tiles[slot]!.resources]));
    for (let i = 0; i < left; i++) {
      let bestSlot: SlotId | null = null;
      for (const [slot, l] of remaining) {
        if (l > 0 && (bestSlot === null || slot < bestSlot)) bestSlot = slot;
      }
      if (bestSlot === null) return null;
      sources.push({ kind: 'tile', slot: bestSlot });
      remaining.set(bestSlot, remaining.get(bestSlot)! - 1);
    }
  }
  return sources;
}

/** Первая (в порядке ALL_INDUSTRIES) отрасль, которую можно бесплатно развить (непустой стек, canDevelop). */
function firstDevelopableIndustry(p: PlayerState): Industry | undefined {
  for (const industry of ALL_INDUSTRIES) {
    const level = nextTileLevel(p, industry);
    if (level !== null && tileDef(industry, level).canDevelop) return industry;
  }
  return undefined;
}

function buildCandidates(state: GameState, player: PlayerId, p: PlayerState): Action[] {
  const actions: Action[] = [];
  const net = playerNetwork(state, player);
  const netEmpty = net.size === 0;

  for (const card of p.hand) {
    const targets: { slot: SlotId; industry: Industry }[] = [];
    if (card.kind === 'location') {
      const locDef = LOCATIONS.find((l) => l.id === card.location);
      if (locDef) {
        for (const slot of locDef.slots) {
          for (const industry of slot.industries) targets.push({ slot: slot.id, industry });
        }
      }
    } else if (card.kind === 'wild-location') {
      for (const locDef of LOCATIONS) {
        if (locDef.kind === 'farm') continue;
        for (const slot of locDef.slots) {
          for (const industry of slot.industries) targets.push({ slot: slot.id, industry });
        }
      }
    } else if (card.kind === 'industry') {
      const locs = netEmpty ? LOCATIONS : LOCATIONS.filter((l) => net.has(l.id));
      for (const locDef of locs) {
        for (const slot of locDef.slots) {
          for (const industry of slot.industries) {
            if (card.industries.includes(industry)) targets.push({ slot: slot.id, industry });
          }
        }
      }
    } else {
      // wild-industry
      const locs = netEmpty ? LOCATIONS : LOCATIONS.filter((l) => net.has(l.id));
      for (const locDef of locs) {
        for (const slot of locDef.slots) {
          for (const industry of slot.industries) targets.push({ slot: slot.id, industry });
        }
      }
    }

    for (const { slot, industry } of targets) {
      const level = nextTileLevel(p, industry);
      if (level === null) continue;
      const def = tileDef(industry, level);
      const location = locationOf(slot);
      const coal = coalSourcesGreedy(state, [location], def.cost.coal);
      const iron = ironSourcesGreedy(state, def.cost.iron);
      actions.push({ type: 'build', card: card.id, slot, industry, coal, iron });
    }
  }
  return actions;
}

function networkCandidates(state: GameState, player: PlayerId, p: PlayerState): Action[] {
  if (p.hand.length === 0) return [];
  const card = p.hand[0]!.id;
  const net = playerNetwork(state, player);
  const netEmpty = net.size === 0;
  const actions: Action[] = [];

  if (state.era === 'canal') {
    const candidates = LINKS.filter(
      (l) => l.canal && !state.links[l.id] && (netEmpty || net.has(l.a) || net.has(l.b)),
    );
    for (const l of candidates) {
      actions.push({ type: 'network', card, links: [l.id], coal: [], beer: [] });
    }
    return actions;
  }

  // era === 'rail'
  const firstCandidates = LINKS.filter(
    (l) => l.rail && !state.links[l.id] && (netEmpty || net.has(l.a) || net.has(l.b)),
  );
  for (const first of firstCandidates) {
    const coal1 = coalSourcesGreedy(state, [first.a, first.b], 1);
    actions.push({ type: 'network', card, links: [first.id], coal: coal1, beer: [] });

    // R8 (final fix wave): зеркалим placeLinksAndCoal в actions/network.ts —
    // связь 1 кладётся, coal1 ТРАТИТСЯ, только потом ищем coal2/пиво для
    // связи 2 (на состоянии, где связь 2 уже тоже положена). Раньше coal2
    // искался на состоянии ДО потраты coal1 — если единственная связанная
    // шахта имела 1 куб, жадный поиск предлагал её же на обе связи, validate()
    // честно отклонял такой кандидат, и вся пара (first, second) пропадала
    // из legalActions, хотя валидная раскладка (2-й уголь с рынка) была.
    let stateAfterFirst = { ...state, links: { ...state.links, [first.id]: player } };
    stateAfterFirst = consumeCoal(stateAfterFirst, coal1).state;

    const netAfterFirst = new Set<NodeId>(netEmpty ? [] : net);
    netAfterFirst.add(first.a);
    netAfterFirst.add(first.b);

    const secondCandidates = LINKS.filter(
      (l) => l.rail && l.id !== first.id && !state.links[l.id] && (netAfterFirst.has(l.a) || netAfterFirst.has(l.b)),
    );
    for (const second of secondCandidates) {
      const stateWithBothLinks = { ...stateAfterFirst, links: { ...stateAfterFirst.links, [second.id]: player } };
      const coal2 = coalSourcesGreedy(stateWithBothLinks, [second.a, second.b], 1);
      const stateAfterBoth = consumeCoal(stateWithBothLinks, coal2).state;
      const beerSlot = beerTileSourceOf(stateAfterBoth, player, [second.a, second.b]);
      if (beerSlot === null) continue;
      actions.push({
        type: 'network',
        card,
        links: [first.id, second.id],
        coal: [coal1[0]!, coal2[0]!],
        beer: [{ kind: 'tile', slot: beerSlot }],
      });
    }
  }
  return actions;
}

function developCandidates(state: GameState, p: PlayerState): Action[] {
  if (p.hand.length === 0) return [];
  const card = p.hand[0]!.id;
  const actions: Action[] = [];

  for (const industry of ALL_INDUSTRIES) {
    const iron = ironSourcesGreedy(state, 1);
    actions.push({ type: 'develop', card, industries: [industry], iron });
  }
  for (let i = 0; i < ALL_INDUSTRIES.length; i++) {
    for (let j = i; j < ALL_INDUSTRIES.length; j++) {
      const iron = ironSourcesGreedy(state, 2);
      actions.push({ type: 'develop', card, industries: [ALL_INDUSTRIES[i]!, ALL_INDUSTRIES[j]!], iron });
    }
  }
  return actions;
}

/**
 * Продажи, которые игрок `player` может сделать на состоянии `state`: по одной
 * канонической раскладке пива на пару (жетон, слот торговца). Без проверки
 * `validate` — это суперсет, фильтруемый вызывающим.
 */
function saleCandidates(state: GameState, player: PlayerId, p: PlayerState): Sale[] {
  const sales: Sale[] = [];
  for (const [slot, tile] of Object.entries(state.tiles)) {
    if (tile.owner !== player) continue;
    if (!SELLABLE.has(tile.industry as SellableIndustry)) continue;
    if (tile.flipped) continue;
    const location = locationOf(slot);
    const def = tileDef(tile.industry, tile.level);

    for (const merchantId of Object.keys(state.merchants) as MerchantId[]) {
      const slots = state.merchants[merchantId];
      if (!slots) continue;
      const merchantDef = MERCHANTS.find((m) => m.id === merchantId)!;
      for (let merchantIndex = 0; merchantIndex < slots.length; merchantIndex++) {
        const merchantSlot = slots[merchantIndex]!;
        if (!merchantSlot.tile.accepts.includes(tile.industry as SellableIndustry)) continue;
        if (!connected(state, location, merchantId)) continue;

        const beer = sellBeerSources(state, player, location, merchantId, merchantIndex, def.beerToSell);
        if (beer === null) continue;

        const sale: Sale = { slot, merchant: merchantId, merchantIndex, beer };
        if (merchantDef.bonus.kind === 'develop') {
          sale.developIndustry = firstDevelopableIndustry(p);
        }
        sales.push(sale);
      }
    }
  }
  return sales;
}

function sellCandidates(state: GameState, player: PlayerId, p: PlayerState): Action[] {
  if (p.hand.length === 0) return [];
  const card = p.hand[0]!.id;
  return saleCandidates(state, player, p).map((sale): Action => ({ type: 'sell', card, sales: [sale] }));
}

/**
 * Продажи, которые можно добавить СЛЕДУЮЩИМИ к уже выбранным `prior` в одном
 * действии «Продать» (правила разрешают несколько продаж за действие).
 * Перечисление идёт на состоянии после последовательного применения `prior`
 * (`processSales`) — поэтому пиво/бочки торговцев, потраченные предыдущими
 * продажами, учтены. Каждый результат проверен `validate` полного действия
 * с `[...prior, sale]`. Читает только поля `PlayerView` (см. шапку файла).
 */
export function legalSales(state: GameState, player: PlayerId, prior: Sale[]): Sale[] {
  if (state.phase !== 'playing') return [];
  if (state.turnOrder[state.turnIndex] !== player) return [];
  const p = state.players.find((x) => x.id === player);
  if (!p || p.hand.length === 0) return [];
  const card = p.hand[0]!.id;

  const after = processSales(state, player, prior);
  if (!after.ok) return [];
  const pAfter = after.state.players.find((x) => x.id === player)!;
  const used = new Set(prior.map((s) => s.slot));

  return saleCandidates(after.state, player, pAfter).filter(
    (sale) => !used.has(sale.slot) && validate(state, player, { type: 'sell', card, sales: [...prior, sale] }).ok,
  );
}

/** Источники железа: жетоны железа с кубами (по слоту), затем рынок (железо можно брать с любого жетона — связь не нужна). */
export function ironOptions(state: GameState): IronSource[] {
  const tiles = Object.entries(state.tiles)
    .filter(([, t]) => t.industry === 'iron' && t.resources > 0)
    .map(([slot]) => slot)
    .sort();
  return [...tiles.map((slot): IronSource => ({ kind: 'tile', slot })), { kind: 'market' }];
}

export function legalActions(state: GameState, player: PlayerId): Action[] {
  if (state.phase !== 'playing') return [];
  if (state.turnOrder[state.turnIndex] !== player) return [];
  const p = state.players.find((x) => x.id === player);
  if (!p || p.hand.length === 0) return [];

  const candidates: Action[] = [];
  for (const c of p.hand) candidates.push({ type: 'pass', card: c.id });
  for (const c of p.hand) candidates.push({ type: 'loan', card: c.id });
  if (p.hand.length >= 3) {
    candidates.push({ type: 'scout', cards: [p.hand[0]!.id, p.hand[1]!.id, p.hand[2]!.id] });
  }
  candidates.push(...buildCandidates(state, player, p));
  candidates.push(...networkCandidates(state, player, p));
  candidates.push(...developCandidates(state, p));
  candidates.push(...sellCandidates(state, player, p));

  return candidates.filter((a) => validate(state, player, a).ok);
}
