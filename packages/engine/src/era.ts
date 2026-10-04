import type { GameEvent, GameState, LocationId, MerchantId, NodeId, PlayerId } from './types';
import { LINKS_BY_ID, LOCATIONS, MERCHANTS, locationOf } from './data/board';
import { tileDef } from './data/industries';
import { incomeLevel } from './data/tracks';
import { deckFor } from './data/cards';
import { cardFromDef } from './setup';
import { shuffle } from './rng';
import { payIncomeAndReorderTurns } from './turn';

// Эпоха закончена, когда колода пуста и ни у одного игрока не осталось карт
// в руке (RULES p.7 "Каждая эпоха заканчивается после раунда, во время
// которого игроки потратили последние карты с руки"). В эпохе ж/д колода
// может опустеть за несколько раундов до того, как опустеют руки — раунды
// в этом случае продолжаются без добора (drawUpTo8 в turn.ts — no-op при
// пустой колоде), пока руки не опустеют сами.
export function isEraOver(state: GameState): boolean {
  return state.deck.length === 0 && state.players.every((p) => p.hand.length === 0);
}

function isLocation(id: NodeId): id is LocationId {
  return LOCATIONS.some((l) => l.id === id);
}

/**
 * ОП за одну "оконечность" связи (RULES p.7 "Получите очки за каналы или
 * железные дороги"): для локации/фермы — сумма linkVp ПЕРЕВЁРНУТЫХ жетонов
 * предприятий в ней (любого владельца); для торговца — фиксированный
 * MerchantDef.linkVp.
 *
 * R2 (final fix wave): начисляется независимо от того, участвует ли этот
 * торговец при данном числе игроков (т.е. заведён ли он в state.merchants).
 * RULES p.7: "Каждый ваш жетон сообщения приносит 1 ОП за каждый символ в
 * локациях, к которым он примыкает" — символ напечатан на клетке локации,
 * это свойство поля, а не текущей партии (см. graph.ts connectedToAnyMerchant
 * за той же логикой для доступа к рынку угля/железа).
 */
function endpointLinkVp(state: GameState, node: NodeId): number {
  if (isLocation(node)) {
    let sum = 0;
    for (const [slot, t] of Object.entries(state.tiles)) {
      if (t.flipped && locationOf(slot) === node) {
        sum += tileDef(t.industry, t.level).linkVp;
      }
    }
    return sum;
  }
  const merchantDef = MERCHANTS.find((m) => m.id === node);
  return merchantDef ? merchantDef.linkVp : 0;
}

/** ОП за построенные связи: каждая связь приносит владельцу сумму по обоим концам (см. endpointLinkVp). */
function scoreLinks(state: GameState): Record<PlayerId, number> {
  const vp: Record<PlayerId, number> = {};
  for (const p of state.players) vp[p.id] = 0;
  for (const [id, owner] of Object.entries(state.links)) {
    const def = LINKS_BY_ID[id];
    if (!def) continue;
    let sum = endpointLinkVp(state, def.a) + endpointLinkVp(state, def.b);
    // D3: жетон сообщения Киддерминстер—Вустер также "оканчивается" на
    // фермерской пивоварне (RULES p.9) — её перевёрнутые жетоны тоже
    // приносят linkVp этой связи, хотя отдельного жетона для фермы нет.
    for (const extra of def.also ?? []) sum += endpointLinkVp(state, extra);
    vp[owner] = (vp[owner] ?? 0) + sum;
  }
  return vp;
}

/** ОП за перевёрнутые жетоны предприятий (RULES p.7, п.2): tileDef(...).vp каждому владельцу; неперевёрнутые — 0. */
function scoreTiles(state: GameState): Record<PlayerId, number> {
  const vp: Record<PlayerId, number> = {};
  for (const p of state.players) vp[p.id] = 0;
  for (const t of Object.values(state.tiles)) {
    if (t.flipped) {
      vp[t.owner] = (vp[t.owner] ?? 0) + tileDef(t.industry, t.level).vp;
    }
  }
  return vp;
}

/** Итоговая таблица партии: ОП, уровень дохода, деньги — сортировка по убыванию ОП, затем дохода, затем денег (RULES p.7 "Победа в игре"). */
export function score(state: GameState): { player: PlayerId; vp: number; income: number; money: number }[] {
  return state.players
    .map((p) => ({ player: p.id, vp: p.vp, income: incomeLevel(p.incomePos), money: p.money }))
    .sort((a, b) => b.vp - a.vp || b.income - a.income || b.money - a.money);
}

/**
 * RULES p.7 "Конец эпохи каналов": убрать в коробку с игрового поля все
 * жетоны предприятий уровня 1 (предприятия уровня 2+ остаются); Controller
 * ruling 2026-09-28 (task-12): также снять все построенные связи (канальные
 * жетоны сообщения физически убираются с поля перед началом эпохи ж/д —
 * стандартное правило Brass: Birmingham, не расписанное отдельным пунктом
 * на этой странице текста, но подразумеваемое разделом "Сообщение в эпоху
 * железных дорог" (p.11): железные дороги строятся на "незастроенных
 * линиях железных дорог", т.е. канальные связи не должны занимать эти же
 * клетки в новой эпохе). Обновить запас пива у торговцев, перемешать новую
 * колоду (deckFor(n) вместо физического объединения стопок сброса — то же
 * множество карт, т.к. к концу эпохи все карты либо у игроков на руках
 * (пусто по isEraOver), либо в общем discard; deckFor(n) даёт тот же состав
 * детерминированно через уже переданный state.rng), раздать по 8 карт,
 * era='rail', round=1, actionsLeft=2, turnIndex — первый игрок в новом
 * turnOrder с непустой рукой (после раздачи это turnOrder[0], т.к. у всех
 * будет по 8 карт), spentThisRound сброшен.
 */
function startRailEra(state: GameState): GameState {
  const tiles: GameState['tiles'] = {};
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.level > 1) tiles[slot] = t;
  }

  const merchants: GameState['merchants'] = {};
  for (const [mid, slots] of Object.entries(state.merchants)) {
    merchants[mid as MerchantId] = slots!.map((s) => ({ ...s, beer: s.tile.accepts.length > 0 }));
  }

  const n = state.players.length as 2 | 3 | 4;
  const [shuffledDefs, rng] = shuffle(deckFor(n), state.rng);
  const shuffledDeck = shuffledDefs.map((def, i) => cardFromDef(def, `r${i}`));

  let cursor = 0;
  const players = state.players.map((p) => {
    const hand = shuffledDeck.slice(cursor, cursor + 8);
    cursor += 8;
    return { ...p, hand };
  });
  const deck = shuffledDeck.slice(cursor);

  const startIndex = state.turnOrder.findIndex((pid) => (players.find((p) => p.id === pid)?.hand.length ?? 0) > 0);

  return {
    ...state,
    tiles,
    links: {},
    merchants,
    deck,
    discard: [],
    players,
    era: 'rail',
    round: 1,
    turnIndex: startIndex === -1 ? 0 : startIndex,
    actionsLeft: 2,
    rng,
    // R6: в эпоху ж/д дополнительная face-down карта в сброс не кладётся
    // (RULES p.5 шаг 9 — разовая часть подготовки ЛИЧНОЙ области в начале
    // ВСЕЙ игры), discard пуст и заполняется заново только обычными
    // (видимыми) сбросами.
    hiddenDiscardCount: 0,
  };
}

export function endEra(state: GameState): { state: GameState; events: GameEvent[] } {
  let cur = state;
  const events: GameEvent[] = [];

  // RULES p.7: "Каждая эпоха заканчивается ПОСЛЕ раунда..." — т.е. обычная
  // процедура конца раунда (доход, затем новый порядок хода по потраченным
  // деньгам — RULES p.6 "Конец раунда") выполняется и для последнего
  // раунда эпохи. Исключение (там же, п.2 "Получите доход"): "вы не
  // получаете доход в конце ПОСЛЕДНЕГО РАУНДА ИГРЫ" — это относится только
  // к раунду, которым заканчивается вся партия (эпоха ж/д), а не к концу
  // эпохи каналов (игра продолжается эпохой ж/д, доход там начисляется как
  // обычно). На конце эпохи ж/д партия просто заканчивается — следующего
  // раунда не будет, поэтому пересчитывать turnOrder/spentThisRound там
  // бессмысленно (Review fix round 1): это делается только для канальной
  // эпохи, вместе с доходом.
  if (cur.era === 'canal') {
    const reordered = payIncomeAndReorderTurns(cur);
    cur = reordered.state;
    events.push(...reordered.events);
    // R5 (final fix wave): turnOrder пересчитан выше (payIncomeAndReorderTurns) —
    // как и в обычном конце раунда (turn.ts endRound), это отражается событием
    // round-end, а не только итоговым era-end.
    events.push({ type: 'round-end', era: cur.era, round: cur.round, turnOrder: cur.turnOrder });
  }

  // RULES p.7 "В конце эпох": 1) очки за связи, 2) очки за перевёрнутые жетоны.
  const linkVp = scoreLinks(cur);
  const tileVp = scoreTiles(cur);
  const gained: Record<PlayerId, number> = {};
  for (const p of cur.players) gained[p.id] = (linkVp[p.id] ?? 0) + (tileVp[p.id] ?? 0);
  cur = { ...cur, players: cur.players.map((p) => ({ ...p, vp: p.vp + (gained[p.id] ?? 0) })) };
  events.push({ type: 'era-end', era: cur.era, vp: gained });

  if (cur.era === 'canal') {
    cur = startRailEra(cur);
    return { state: cur, events };
  }

  cur = { ...cur, phase: 'finished' };
  const ranking = score(cur).map((r) => r.player);
  events.push({ type: 'game-end', ranking });
  return { state: cur, events };
}
