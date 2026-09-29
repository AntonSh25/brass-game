import type {
  Action,
  GameEvent,
  GameState,
  Industry,
  LocationId,
  PlacedTile,
  PlayerId,
  PlayerState,
  ValidationResult,
} from '../types';
import { connectedToAnyMerchant, playerNetwork } from '../graph';
import { LOCATIONS, SLOTS, locationOf } from '../data/board';
import { tileDef } from '../data/industries';
import { coalSellIncome, ironSellIncome } from '../data/tracks';
import { consumeCoal, consumeIron, flipTile, validateCoal, validateIron } from '../resources';
import { spend } from '../turn';

type BuildAction = Extract<Action, { type: 'build' }>;

// RULES p.9-10 "Строительство" (+ "Строительство при отсутствии ваших
// жетонов на поле", "Фермерские пивоварни", "Перемещение угля и железа на
// рынок"): см. подробный разбор в отчёте задачи.

const INDUSTRY_NAME: Record<Industry, string> = {
  cotton: 'хлопковую фабрику',
  manufacturer: 'мануфактуру',
  pottery: 'гончарную мастерскую',
  coal: 'угольную шахту',
  iron: 'литейный завод',
  brewery: 'пивоварню',
};

/** Уровень жетона отрасли, который игрок построит следующим; null — жетоны кончились. */
export function nextTileLevel(player: PlayerState, industry: Industry): number | null {
  const stack = player.matStack[industry];
  return stack.length > 0 ? stack[0]! : null;
}

/**
 * RULES p.9 "Строительство при отсутствии ваших жетонов на поле": если на
 * игровом поле нет жетонов предприятий и связей игрока, карту отрасли можно
 * сыграть для постройки этой отрасли в ЛЮБОЙ локации с подходящей клеткой —
 * не только в своей сети. Controller ruling 2026-09-28: это определяется
 * пустой сетью игрока (playerNetwork(...).size === 0), а не флагом
 * hasBuiltOrLinked — жетоны/связи могут выбывать из сети в конце эпохи, а
 * флаг остаётся true.
 */
function industryCardLocationAllowed(state: GameState, player: PlayerId, location: LocationId): boolean {
  const net = playerNetwork(state, player);
  return net.size === 0 || net.has(location);
}

/**
 * RULES p.9 "Строительство", пункт 2: «Если возможно, выложите жетон
 * предприятия на клетку, изображающую только это предприятие. В противном
 * случае, выложите жетон на клетку, изображающую это и ещё одно
 * предприятие.» — приоритет однозначковых клеток над двузначковыми.
 */
function hasFreeSingleIconSlot(state: GameState, location: LocationId, industry: Industry): boolean {
  const locDef = LOCATIONS.find((l) => l.id === location);
  if (!locDef) return false;
  return locDef.slots.some(
    (s) => s.industries.length === 1 && s.industries[0] === industry && !state.tiles[s.id],
  );
}

export function validateBuild(state: GameState, player: PlayerId, action: BuildAction): ValidationResult {
  const p = state.players.find((x) => x.id === player)!;
  const card = p.hand.find((c) => c.id === action.card)!;
  const slotDef = SLOTS[action.slot];
  if (!slotDef) return { ok: false, reason: `слот ${action.slot} не существует` };
  const location = slotDef.location;
  const locDef = LOCATIONS.find((l) => l.id === location)!;

  // RULES p.9: какие локации доступны в зависимости от типа сброшенной карты.
  switch (card.kind) {
    case 'location':
      // «Сбросьте её для строительства предприятия любой отрасли в локации,
      // указанной на карте (даже если эта локация не является частью вашей
      // транспортной сети).»
      if (card.location !== location) {
        return { ok: false, reason: 'карта локации не подходит для этого города' };
      }
      break;
    case 'wild-location':
      // «Разыграйте её в качестве карты любой локации, за исключением
      // фермерской пивоварни.»
      if (locDef.kind === 'farm') {
        return { ok: false, reason: 'джокер-локацию нельзя использовать для фермерской пивоварни' };
      }
      break;
    case 'industry':
      if (!card.industries.includes(action.industry)) {
        return { ok: false, reason: 'эта карта не подходит для выбранной отрасли' };
      }
      if (!industryCardLocationAllowed(state, player, location)) {
        return { ok: false, reason: 'локация не в вашей транспортной сети' };
      }
      break;
    case 'wild-industry':
      // «Разыграйте её в качестве карты любой отрасли.»
      if (!industryCardLocationAllowed(state, player, location)) {
        return { ok: false, reason: 'локация не в вашей транспортной сети' };
      }
      break;
    default: {
      const _exhaustive: never = card;
      return _exhaustive;
    }
  }

  if (!slotDef.industries.includes(action.industry)) {
    return { ok: false, reason: 'этот слот не подходит для выбранной отрасли' };
  }

  const existing = state.tiles[action.slot];

  // RULES p.10 "Перестройка": можно построить предприятие на клетке с уже
  // выложенным жетоном предприятия ТОГО ЖЕ ТИПА и более низкого уровня —
  // старый жетон просто заменяется новым (стоимость строительства платится
  // как обычно). «Замена своего жетона» — любое предприятие. «Замена чужого
  // жетона» — только угольная шахта или литейный завод, и только когда «на
  // всём игровом поле, включая соответствующий рынок, не должно быть
  // кубиков того же типа, что и жетон заменяемого предприятия».
  if (existing) {
    if (existing.industry !== action.industry) {
      return { ok: false, reason: 'здесь уже построено предприятие другой отрасли — перестройка невозможна' };
    }
    if (existing.owner !== player) {
      if (action.industry !== 'coal' && action.industry !== 'iron') {
        return {
          ok: false,
          reason: 'чужой жетон можно перестроить только для угольной шахты или литейного завода',
        };
      }
      const marketLeft = action.industry === 'coal' ? state.coalMarket : state.ironMarket;
      if (marketLeft > 0) {
        return {
          ok: false,
          reason: 'на рынке ещё остались кубики этого ресурса — перестройка чужого жетона невозможна',
        };
      }
      const anyOnBoard = Object.values(state.tiles).some(
        (t) => t.industry === action.industry && t.resources > 0,
      );
      if (anyOnBoard) {
        return {
          ok: false,
          reason: 'на поле ещё остались кубики этого ресурса — перестройка чужого жетона невозможна',
        };
      }
    }
  } else if (slotDef.industries.length > 1 && hasFreeSingleIconSlot(state, location, action.industry)) {
    return { ok: false, reason: 'сначала нужно занять клетку с одним значком этой отрасли' };
  }

  const level = nextTileLevel(p, action.industry);
  if (level === null) {
    return { ok: false, reason: 'у вас не осталось жетонов этой отрасли' };
  }
  if (existing && level <= existing.level) {
    return { ok: false, reason: 'перестройка возможна только на жетон более высокого уровня' };
  }
  const def = tileDef(action.industry, level);
  if (!def.eras.includes(state.era)) {
    return { ok: false, reason: 'Этот жетон нельзя строить в эту эпоху — модернизируйте его' };
  }

  if (state.era === 'canal') {
    // RULES p.10 «Строительство в эпоху каналов»: в одной локации у игрока
    // может быть построено не более 1 предприятия. При перестройке своего
    // же жетона в этой же клетке число своих жетонов в локации не растёт —
    // клетка, которую мы перестраиваем, исключается из подсчёта.
    const ownCount = Object.entries(state.tiles).filter(
      ([slot, t]) => slot !== action.slot && t.owner === player && locationOf(slot) === location,
    ).length;
    if (ownCount >= 1) {
      return { ok: false, reason: 'в эпоху каналов в одной локации можно построить не более одного своего жетона' };
    }
  }

  const coalCheck = validateCoal(state, [location], action.coal, def.cost.coal);
  if (!coalCheck.ok) return coalCheck;
  const ironCheck = validateIron(state, action.iron, def.cost.iron);
  if (!ironCheck.ok) return ironCheck;

  const coalCost = consumeCoal(state, action.coal).cost;
  const ironCost = consumeIron(state, action.iron).cost;
  const totalMoney = def.cost.money + coalCost + ironCost;
  if (p.money < totalMoney) {
    return { ok: false, reason: 'не хватает денег для постройки' };
  }

  return { ok: true };
}

export function applyBuild(
  state: GameState,
  player: PlayerId,
  action: BuildAction,
): { state: GameState; events: GameEvent[] } {
  const p = state.players.find((x) => x.id === player)!;
  const location = locationOf(action.slot);
  const level = nextTileLevel(p, action.industry)!;
  const def = tileDef(action.industry, level);

  let cur = state;
  const subEvents: GameEvent[] = [];

  // Расход угля/железа СНАЧАЛА — новый жетон никогда не источник для себя же.
  const coalR = consumeCoal(cur, action.coal);
  cur = coalR.state;
  subEvents.push(...coalR.events);

  const ironR = consumeIron(cur, action.iron);
  cur = ironR.state;
  subEvents.push(...ironR.events);

  const totalMoney = def.cost.money + coalR.cost + ironR.cost;
  cur = spend(cur, player, totalMoney);

  const initialResources =
    action.industry === 'brewery' ? (cur.era === 'rail' ? def.producesRail! : def.produces) : def.produces;

  const tile: PlacedTile = {
    owner: player,
    industry: action.industry,
    level,
    flipped: false,
    resources: initialResources,
  };
  cur = {
    ...cur,
    tiles: { ...cur.tiles, [action.slot]: tile },
    players: cur.players.map((x) =>
      x.id === player
        ? {
            ...x,
            hasBuiltOrLinked: true,
            matStack: { ...x.matStack, [action.industry]: x.matStack[action.industry].slice(1) },
          }
        : x,
    ),
  };

  // RULES p.9 «Перемещение угля и железа на рынок»: угольная шахта продаёт,
  // только если связана хотя бы с одним торговцем (даже без жетона
  // коммерсанта на клетке); литейный завод продаёт всегда.
  if (action.industry === 'coal' && initialResources > 0 && connectedToAnyMerchant(cur, [location])) {
    const { sold, money } = coalSellIncome(cur.coalMarket, initialResources);
    if (sold > 0) {
      const remaining = initialResources - sold;
      cur = {
        ...cur,
        coalMarket: cur.coalMarket + sold,
        tiles: { ...cur.tiles, [action.slot]: { ...cur.tiles[action.slot]!, resources: remaining } },
        players: cur.players.map((x) => (x.id === player ? { ...x, money: x.money + money } : x)),
      };
      subEvents.push({ type: 'resource-moved', resource: 'coal', from: action.slot, to: 'market', count: sold });
      if (remaining <= 0) {
        const flip = flipTile(cur, action.slot);
        cur = flip.state;
        subEvents.push(...flip.events);
      }
    }
  } else if (action.industry === 'iron' && initialResources > 0) {
    const { sold, money } = ironSellIncome(cur.ironMarket, initialResources);
    if (sold > 0) {
      const remaining = initialResources - sold;
      cur = {
        ...cur,
        ironMarket: cur.ironMarket + sold,
        tiles: { ...cur.tiles, [action.slot]: { ...cur.tiles[action.slot]!, resources: remaining } },
        players: cur.players.map((x) => (x.id === player ? { ...x, money: x.money + money } : x)),
      };
      subEvents.push({ type: 'resource-moved', resource: 'iron', from: action.slot, to: 'market', count: sold });
      if (remaining <= 0) {
        const flip = flipTile(cur, action.slot);
        cur = flip.state;
        subEvents.push(...flip.events);
      }
    }
  }

  const locDef = LOCATIONS.find((l) => l.id === location)!;
  const overbuilt = state.tiles[action.slot];
  const verb = overbuilt ? 'перестраивает' : 'строит';
  const actionEvent: GameEvent = {
    type: 'action',
    player,
    action,
    text: `${player}: ${verb} ${INDUSTRY_NAME[action.industry]} (уровень ${level}) в «${locDef.name}»`,
  };

  return { state: cur, events: [actionEvent, ...subEvents] };
}
