import type { Card, CardId, GameEvent, GameState, PlayerId } from './types';
import { tileDef } from './data/industries';
import { incomeLevel } from './data/tracks';
import { endEra, isEraOver } from './era';

/** Сбрасывает карты `ids` из руки `player`: джокеры — в свои стопки, остальные — в общий discard. */
export function discardCards(state: GameState, player: PlayerId, ids: CardId[]): GameState {
  const idSet = new Set(ids);
  const p = state.players.find((x) => x.id === player);
  if (!p) return state;

  const removed: Card[] = [];
  const newHand: Card[] = [];
  for (const c of p.hand) {
    if (idSet.has(c.id)) removed.push(c);
    else newHand.push(c);
  }
  if (removed.length === 0) return state;

  const newWildLocations = [...state.wildLocations];
  const newWildIndustries = [...state.wildIndustries];
  const newDiscard = [...state.discard];
  for (const c of removed) {
    if (c.kind === 'wild-location') newWildLocations.push(c);
    else if (c.kind === 'wild-industry') newWildIndustries.push(c);
    else newDiscard.push(c);
  }

  return {
    ...state,
    players: state.players.map((x) => (x.id === player ? { ...x, hand: newHand } : x)),
    wildLocations: newWildLocations,
    wildIndustries: newWildIndustries,
    discard: newDiscard,
  };
}

/** Списывает `amount` денег с игрока и учитывает их в spentThisRound (RULES: порядок хода следующего раунда). */
export function spend(state: GameState, player: PlayerId, amount: number): GameState {
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === player ? { ...p, money: p.money - amount, spentThisRound: p.spentThisRound + amount } : p,
    ),
  };
}

function drawUpTo8(state: GameState, player: PlayerId): GameState {
  const p = state.players.find((x) => x.id === player);
  if (!p || p.hand.length >= 8 || state.deck.length === 0) return state;
  const deck = [...state.deck];
  const hand = [...p.hand];
  while (hand.length < 8 && deck.length > 0) {
    hand.push(deck.shift()!);
  }
  return {
    ...state,
    deck,
    players: state.players.map((x) => (x.id === player ? { ...x, hand } : x)),
  };
}

/** Первый индекс в `turnOrder`, начиная с `fromIndex` (включительно), чей игрок с непустой рукой; null — если такого нет. */
function firstNonEmptyHandIndex(state: GameState, turnOrder: PlayerId[], fromIndex: number): number | null {
  for (let i = fromIndex; i < turnOrder.length; i++) {
    const pid = turnOrder[i]!;
    const p = state.players.find((x) => x.id === pid)!;
    if (p.hand.length > 0) return i;
  }
  return null;
}

/** Следующий индекс в turnOrder начиная с `fromIndex + 1`, пропуская игроков с пустой рукой; null — если такого нет (конец раунда). */
function nextTurnIndex(state: GameState, fromIndex: number): number | null {
  return firstNonEmptyHandIndex(state, state.turnOrder, fromIndex + 1);
}

/**
 * Завершает действие: actionsLeft--; при достижении 0 — добор текущего
 * игрока до 8 карт (пока есть колода), переход к следующему игроку
 * (пропуская пустые руки) с новым actionsLeft; если следующего нет — endRound.
 */
export function afterAction(state: GameState): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  const currentIndex = state.turnIndex;
  const player = state.turnOrder[currentIndex]!;
  const actionsLeft = state.actionsLeft - 1;

  if (actionsLeft > 0) {
    return { state: { ...state, actionsLeft }, events };
  }

  let cur = drawUpTo8(state, player);
  cur = { ...cur, actionsLeft };

  const nextIndex = nextTurnIndex(cur, currentIndex);
  if (nextIndex === null) {
    return endRound(cur);
  }

  const newActionsLeft = cur.era === 'canal' && cur.round === 1 ? 1 : 2;
  return { state: { ...cur, turnIndex: nextIndex, actionsLeft: newActionsLeft }, events };
}

/**
 * Начисляет доход игроку по уровню на его шкале дохода. Отрицательный доход,
 * который не покрыт деньгами, гасится продажей самых дешёвых (по cost.money)
 * жетонов игрока на поле за floor(cost.money/2) каждый, пока долг не покрыт
 * или жетоны не кончились; неоплаченный остаток (жетонов больше нет) — минус
 * 1 ОП за £1 (ОП не ниже 0). RULES p.6 "Вы забираете себе все деньги,
 * которые, возможно, остались после выплаты банку": если выручка от
 * последнего проданного жетона превышает остаток долга, разница остаётся у
 * игрока (money = revenue − debt), а не сгорает. Деньги никогда не
 * становятся отрицательными.
 *
 * MVP: жетон для продажи выбирает движок (самый дешёвый по cost.money;
 * при равенстве — первый по ключу slot), а не игрок — правила оставляют
 * выбор жетона игроку, но для этого нужен интерактивный запрос, которого
 * пока нет в движке.
 */
export function payIncome(state: GameState, player: PlayerId): { state: GameState; events: GameEvent[] } {
  const p = state.players.find((x) => x.id === player);
  if (!p) return { state, events: [] };

  const amount = incomeLevel(p.incomePos);
  const events: GameEvent[] = [{ type: 'income', player, amount }];

  let money = p.money;
  let vp = p.vp;
  let tiles = state.tiles;

  if (amount >= 0) {
    money += amount;
  } else {
    let debt = -amount;
    if (money >= debt) {
      money -= debt;
      debt = 0;
    } else {
      debt -= money;
      money = 0;
      while (debt > 0) {
        const ownSlots = Object.entries(tiles).filter(([, t]) => t.owner === player);
        if (ownSlots.length === 0) break;
        let cheapestSlot = ownSlots[0]![0];
        let cheapestCost = tileDef(ownSlots[0]![1].industry, ownSlots[0]![1].level).cost.money;
        for (const [slot, t] of ownSlots) {
          const cost = tileDef(t.industry, t.level).cost.money;
          if (cost < cheapestCost) {
            cheapestCost = cost;
            cheapestSlot = slot;
          }
        }
        const revenue = Math.floor(cheapestCost / 2);
        const restTiles = { ...tiles };
        delete restTiles[cheapestSlot];
        tiles = restTiles;
        events.push({ type: 'tile-removed', slot: cheapestSlot, reason: 'shortfall' });
        if (revenue >= debt) {
          money += revenue - debt;
          debt = 0;
        } else {
          debt -= revenue;
        }
      }
      if (debt > 0) {
        vp = Math.max(0, vp - debt);
      }
    }
  }

  const newPlayers = state.players.map((x) => (x.id === player ? { ...x, money, vp } : x));
  return { state: { ...state, players: newPlayers, tiles }, events };
}

/**
 * Доход всем игрокам по turnOrder, затем новый turnOrder — стабильная
 * сортировка по возрастанию spentThisRound (равные — в прежнем относительном
 * порядке; Array.sort в ES2019+ стабилен), spentThisRound сброшен у всех.
 * RULES p.6 "Конец раунда" / p.7 "Конец эпохи каналов" — эта процедура общая
 * для конца обычного раунда (endRound ниже) и для конца эпохи каналов
 * (era.ts endEra, где раунд, последним в эпохе, проходит её же — до
 * подсчёта ОП за связи/жетоны), поэтому вынесена в один helper.
 */
export function payIncomeAndReorderTurns(state: GameState): { state: GameState; events: GameEvent[] } {
  let cur = state;
  const events: GameEvent[] = [];
  for (const pid of cur.turnOrder) {
    const r = payIncome(cur, pid);
    cur = r.state;
    events.push(...r.events);
  }

  const spentOf = new Map(cur.players.map((p) => [p.id, p.spentThisRound] as const));
  const newTurnOrder = [...cur.turnOrder].sort((a, b) => spentOf.get(a)! - spentOf.get(b)!);

  cur = {
    ...cur,
    turnOrder: newTurnOrder,
    players: cur.players.map((p) => ({ ...p, spentThisRound: 0 })),
  };
  return { state: cur, events };
}

/**
 * Конец раунда: если эпоха закончена — endEra; иначе payIncomeAndReorderTurns,
 * round++, turnIndex — первый в новом turnOrder с непустой рукой, actionsLeft=2.
 */
export function endRound(state: GameState): { state: GameState; events: GameEvent[] } {
  if (isEraOver(state)) return endEra(state);

  const reordered = payIncomeAndReorderTurns(state);
  let cur = reordered.state;
  const events = reordered.events;

  // Начинать новый раунд с игрока, чья рука в этот момент пуста, — тупик
  // (некому ходить, пока следующий afterAction не доберёт ему карты). Ищем
  // первого в новом turnOrder с непустой рукой; isEraOver(state) выше уже
  // false, значит хотя бы один такой игрок гарантированно есть.
  const startIndex = firstNonEmptyHandIndex(cur, cur.turnOrder, 0) ?? 0;

  // Событие несёт номер закончившегося раунда — до увеличения счётчика.
  events.push({ type: 'round-end', era: cur.era, round: cur.round, turnOrder: cur.turnOrder });
  cur = {
    ...cur,
    turnIndex: startIndex,
    actionsLeft: 2,
    round: cur.round + 1,
  };

  return { state: cur, events };
}
