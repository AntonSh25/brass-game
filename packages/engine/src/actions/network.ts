import type {
  Action,
  GameEvent,
  GameState,
  NodeId,
  PlayerId,
  ValidationResult,
} from '../types';
import { playerNetwork } from '../graph';
import { LINKS_BY_ID, LOCATIONS, MERCHANTS } from '../data/board';
import { beerOptions, consumeCoal, validateCoal, consumeBeer } from '../resources';
import { spend } from '../turn';

type NetworkAction = Extract<Action, { type: 'network' }>;

// RULES p.11 "Сообщение" (+ "Сообщение в эпоху каналов" / "Сообщение в
// эпоху железных дорог"): см. подробный разбор в отчёте задачи.
//  - Эпоха каналов: ровно 1 канал за действие, £3, только на незастроенных
//    линиях каналов; уголь/пиво не тратятся.
//  - Эпоха ж/д: 1 железная дорога за £5, ИЛИ 2 железные дороги за £15 + 1
//    пиво (обязательно из пивоварни — не с клетки торговца; если пивоварня
//    чужая, она должна соединяться со ВТОРОЙ из двух прокладываемых ж/д,
//    "после размещения"); только на незастроенных линиях ж/д. За каждую
//    железную дорогу нужно потратить 1 уголь, и она "должна соединяться с
//    источником угля (после размещения)" — т.е. сама прокладываемая связь
//    уже считается частью сети при поиске угля для неё.
//  - Жетон сообщения (связь) должен примыкать к локации, являющейся частью
//    транспортной сети игрока (RULES p.11 "Чтобы выполнить действие
//    сообщения", пункт 2; исключение — пустая сеть, см. build.ts /
//    industryCardLocationAllowed и Controller ruling 2026-09-28, Review
//    Focus 4: та же логика распространяется и на связи).

function nodeName(id: NodeId): string {
  const loc = LOCATIONS.find((l) => l.id === id);
  if (loc) return loc.name;
  const merchant = MERCHANTS.find((m) => m.id === id);
  return merchant ? merchant.name : id;
}

function baseCost(state: GameState, linkCount: number): number {
  if (state.era === 'canal') return 3;
  return linkCount === 1 ? 5 : 15;
}

/**
 * Прогоняет размещение связей по порядку (каждая следующая — с уже
 * положенными предыдущими в `state.links`, RULES p.11 "после размещения"),
 * проверяя примыкание к сети, флаги canal/rail и (в эпоху ж/д) уголь для
 * каждой связи по очереди — так что шахта, опустошённая первой связью, не
 * может быть повторно использована для второй (Review Focus / брифинг
 * задачи 11). Возвращает либо первую ошибку, либо итоговое состояние с
 * положенными связями и потраченным углём (без денег — деньги списываются
 * отдельно, см. validateNetwork/applyNetwork).
 */
function placeLinksAndCoal(
  state: GameState,
  player: PlayerId,
  action: NetworkAction,
): { ok: true; state: GameState; coalCost: number; events: GameEvent[] } | { ok: false; reason: string } {
  const initialNetwork = playerNetwork(state, player);
  const netEmpty = initialNetwork.size === 0;

  let cur = state;
  let coalCost = 0;
  const events: GameEvent[] = [];

  for (let i = 0; i < action.links.length; i++) {
    const id = action.links[i]!;
    const def = LINKS_BY_ID[id];
    if (!def) return { ok: false, reason: `связь ${id} не существует` };
    if (cur.links[id]) return { ok: false, reason: `связь ${id} уже построена` };
    if (state.era === 'canal' && !def.canal) {
      return { ok: false, reason: `связь ${id} не является каналом` };
    }
    if (state.era === 'rail' && !def.rail) {
      return { ok: false, reason: `связь ${id} не является железной дорогой` };
    }

    if (!(i === 0 && netEmpty)) {
      const net = playerNetwork(cur, player);
      if (!net.has(def.a) && !net.has(def.b)) {
        return { ok: false, reason: `связь ${id} не примыкает к вашей транспортной сети` };
      }
    }

    // Связь считается положенной уже для поиска угля под неё же саму (RULES p.11).
    cur = { ...cur, links: { ...cur.links, [id]: player } };

    if (state.era === 'rail') {
      const coalSrc = action.coal[i]!;
      const coalCheck = validateCoal(cur, [def.a, def.b], [coalSrc], 1);
      if (!coalCheck.ok) return coalCheck;
      const consumed = consumeCoal(cur, [coalSrc]);
      cur = consumed.state;
      coalCost += consumed.cost;
      events.push(...consumed.events);
    }
  }

  return { ok: true, state: cur, coalCost, events };
}

export function validateNetwork(state: GameState, player: PlayerId, action: NetworkAction): ValidationResult {
  const p = state.players.find((x) => x.id === player)!;
  const links = action.links;

  if (state.era === 'canal') {
    if (links.length !== 1) {
      return { ok: false, reason: 'в эпоху каналов можно проложить ровно 1 канал за действие' };
    }
    if (action.coal.length !== 0) {
      return { ok: false, reason: 'прокладка канала не требует угля' };
    }
    if (action.beer.length !== 0) {
      return { ok: false, reason: 'прокладка канала не требует пива' };
    }
  } else {
    if (links.length !== 1 && links.length !== 2) {
      return { ok: false, reason: 'в эпоху железных дорог можно проложить 1 или 2 железные дороги за действие' };
    }
    if (action.coal.length !== links.length) {
      return { ok: false, reason: `нужно указать уголь для каждой из ${links.length} железных дорог` };
    }
    if (links.length === 1 && action.beer.length !== 0) {
      return { ok: false, reason: 'для одной железной дороги пиво не требуется' };
    }
    if (links.length === 2 && action.beer.length !== 1) {
      return { ok: false, reason: 'для двух железных дорог нужна ровно 1 бочка пива' };
    }
  }

  if (new Set(links).size !== links.length) {
    return { ok: false, reason: 'связи не должны повторяться' };
  }

  const placed = placeLinksAndCoal(state, player, action);
  if (!placed.ok) return placed;
  let cur = placed.state;

  if (state.era === 'rail' && links.length === 2) {
    const beerSrc = action.beer[0]!;
    if (beerSrc.kind !== 'tile') {
      return { ok: false, reason: 'пиво для второй железной дороги нужно брать из пивоварни, а не у торговца' };
    }
    const secondDef = LINKS_BY_ID[links[1]!]!;
    const opts = beerOptions(cur, player, [secondDef.a, secondDef.b]);
    if (!opts.includes(beerSrc.slot)) {
      return {
        ok: false,
        reason: 'эта пивоварня недоступна для второй железной дороги (чужая пивоварня должна быть с ней связана)',
      };
    }
  }

  const totalMoney = baseCost(state, links.length) + placed.coalCost;
  if (p.money < totalMoney) {
    return { ok: false, reason: 'не хватает денег для прокладки пути' };
  }

  return { ok: true };
}

export function applyNetwork(
  state: GameState,
  player: PlayerId,
  action: NetworkAction,
): { state: GameState; events: GameEvent[] } {
  const placed = placeLinksAndCoal(state, player, action);
  if (!placed.ok) throw new Error(placed.reason);
  let cur = placed.state;
  const subEvents: GameEvent[] = [...placed.events];

  if (state.era === 'rail' && action.links.length === 2) {
    const beerR = consumeBeer(cur, [action.beer[0]!]);
    cur = beerR.state;
    subEvents.push(...beerR.events);
  }

  const totalMoney = baseCost(state, action.links.length) + placed.coalCost;
  cur = spend(cur, player, totalMoney);

  cur = {
    ...cur,
    players: cur.players.map((x) => (x.id === player ? { ...x, hasBuiltOrLinked: true } : x)),
  };

  const defs = action.links.map((id) => LINKS_BY_ID[id]!);
  const names = defs.map((d) => `${nodeName(d.a)}—${nodeName(d.b)}`).join(', ');
  const verb =
    state.era === 'canal' ? 'прокладывает канал' : action.links.length === 1 ? 'строит железную дорогу' : 'строит 2 железные дороги';
  const actionEvent: GameEvent = {
    type: 'action',
    player,
    action,
    text: `${player}: ${verb} (${names})`,
  };

  return { state: cur, events: [actionEvent, ...subEvents] };
}
