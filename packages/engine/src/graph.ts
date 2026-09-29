import type { GameState, NodeId, PlayerId, SlotId } from './types';
import { LINKS_BY_ID, MERCHANTS, locationOf } from './data/board';

// Граф связей и сеть игрока.
// RULES p.6 "Строительство"/"Соединение" — сеть игрока = локации с его
// жетонами предприятий плюс оба конца его связей (каналов/ж.д.).

/** Локации с жетонами `player` + оба конца его построенных связей. */
export function playerNetwork(state: GameState, player: PlayerId): Set<NodeId> {
  const net = new Set<NodeId>();
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.owner === player) net.add(locationOf(slot));
  }
  for (const [linkId, owner] of Object.entries(state.links)) {
    if (owner !== player) continue;
    const def = LINKS_BY_ID[linkId];
    if (!def) continue;
    net.add(def.a);
    net.add(def.b);
    for (const extra of def.also ?? []) net.add(extra);
  }
  return net;
}

export function isInNetwork(state: GameState, player: PlayerId, location: NodeId): boolean {
  return playerNetwork(state, player).has(location);
}

/** Список соседей узла по всем ПОСТРОЕННЫМ связям (любых игроков). */
function builtNeighbors(state: GameState): Map<NodeId, NodeId[]> {
  const adj = new Map<NodeId, NodeId[]>();
  const push = (a: NodeId, b: NodeId) => {
    const list = adj.get(a);
    if (list) list.push(b);
    else adj.set(a, [b]);
  };
  for (const linkId of Object.keys(state.links)) {
    const def = LINKS_BY_ID[linkId];
    if (!def) continue;
    push(def.a, def.b);
    push(def.b, def.a);
    for (const extra of def.also ?? []) {
      push(def.a, extra);
      push(extra, def.a);
      push(def.b, extra);
      push(extra, def.b);
    }
  }
  return adj;
}

/** Мульти-источниковый BFS по построенным связям (любых игроков). */
export function distances(state: GameState, from: NodeId[]): Map<NodeId, number> {
  const adj = builtNeighbors(state);
  const dist = new Map<NodeId, number>();
  const queue: NodeId[] = [];
  for (const f of from) {
    if (!dist.has(f)) {
      dist.set(f, 0);
      queue.push(f);
    }
  }
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head]!;
    head++;
    const d = dist.get(cur)!;
    for (const next of adj.get(cur) ?? []) {
      if (!dist.has(next)) {
        dist.set(next, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Связаны ли `from` и `to` по построенным связям любых игроков (сам с собой — всегда). */
export function connected(state: GameState, from: NodeId, to: NodeId): boolean {
  return distances(state, [from]).has(to);
}

/**
 * Есть ли связь хотя бы с одной из 5 локаций коммерсантов.
 * RULES p.8 "Потребление угля" п.2: "необходимо соединение с символом
 * (иконка коммерсанта), который встречается на ВСЕХ локациях с клетками
 * коммерсантов (Уоррингтон, Шрусбери, Ноттингем, Глостер и Оксфорд)" — и
 * там же "Строительство при отсутствии ваших жетонов на поле" (RULES p.9)
 * говорит про шахту, "соединённую с какой-либо клеткой коммерсанта (ДАЖЕ
 * БЕЗ ЖЕТОНА КОММЕРСАНТА)". Символ на клетке — часть печатного поля, не
 * зависит от того, участвует ли этот торговец при данном числе игроков
 * (т.е. заведён ли он в state.merchants) — поэтому здесь проверяются все
 * 5 локаций MERCHANTS, а не только активные для текущей партии.
 */
export function connectedToAnyMerchant(state: GameState, from: NodeId[]): boolean {
  const dist = distances(state, from);
  for (const merchant of MERCHANTS) {
    if (dist.has(merchant.id)) return true;
  }
  return false;
}

/**
 * Непустые угольные жетоны, связанные (по построенным связям) с `at`, на
 * минимальном расстоянии. Шахта в той же локации, что и элемент `at`, имеет
 * расстояние 0. `null`, если связанного угля нет вообще.
 */
export function coalOptions(state: GameState, at: NodeId[]): { closest: SlotId[]; distance: number } | null {
  const dist = distances(state, at);
  let best: number | null = null;
  let closest: SlotId[] = [];
  for (const [slot, t] of Object.entries(state.tiles)) {
    if (t.industry !== 'coal' || t.resources <= 0) continue;
    const d = dist.get(locationOf(slot));
    if (d === undefined) continue;
    if (best === null || d < best) {
      best = d;
      closest = [slot];
    } else if (d === best) {
      closest.push(slot);
    }
  }
  if (best === null) return null;
  closest.sort();
  return { closest, distance: best };
}
