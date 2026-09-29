import type {
  Action,
  BeerSource,
  CardId,
  CoalSource,
  GameEvent,
  GameState,
  Industry,
  IronSource,
  MerchantId,
  PlayerId,
  ValidationResult,
} from './types';
import { validatePass, applyPass } from './actions/pass';
import { validateLoan, applyLoan } from './actions/loan';
import { validateScout, applyScout } from './actions/scout';
import { validateBuild, applyBuild } from './actions/build';
import { validateNetwork, applyNetwork } from './actions/network';
import { validateDevelop, applyDevelop } from './actions/develop';
import { validateSell, applySell } from './actions/sell';
import { discardCards, afterAction } from './turn';
import { LINKS_BY_ID, MERCHANTS, SLOTS } from './data/board';

function cardIdsOf(action: Action): CardId[] {
  return action.type === 'scout' ? [...action.cards] : [action.card];
}

// R3 (final fix wave): validate() запускается сервером на действиях
// недоверенного клиента и обязан никогда не кидать исключение — только
// { ok:false, reason } на русском (RULES не описывает эту проверку, это
// защита движка). Ниже — guard формы Action, отклоняющий любой мусор ДО
// того, как он дойдёт до cardIdsOf()/validateX() (которые предполагают
// правильную форму и могут упасть на .length/.find/итерации по не-массиву).

const KNOWN_ACTION_TYPES = new Set<Action['type']>([
  'build', 'network', 'develop', 'sell', 'loan', 'scout', 'pass',
]);
const INDUSTRIES = new Set<Industry>(['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery']);
const MERCHANT_IDS = new Set<MerchantId>(MERCHANTS.map((m) => m.id));

const isString = (x: unknown): x is string => typeof x === 'string';
const isArray = (x: unknown): x is unknown[] => Array.isArray(x);
const isPlainObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isValidIndustry(x: unknown): x is Industry {
  return isString(x) && INDUSTRIES.has(x as Industry);
}

function isValidCoalSource(x: unknown): x is CoalSource {
  if (!isPlainObject(x)) return false;
  if (x.kind === 'market') return true;
  if (x.kind === 'tile') return isString(x.slot) && !!SLOTS[x.slot];
  return false;
}

function isValidIronSource(x: unknown): x is IronSource {
  if (!isPlainObject(x)) return false;
  if (x.kind === 'market') return true;
  if (x.kind === 'tile') return isString(x.slot) && !!SLOTS[x.slot];
  return false;
}

function isValidBeerSource(x: unknown): x is BeerSource {
  if (!isPlainObject(x)) return false;
  if (x.kind === 'tile') return isString(x.slot) && !!SLOTS[x.slot];
  if (x.kind === 'merchant') return isString(x.merchant) && MERCHANT_IDS.has(x.merchant as MerchantId) && typeof x.index === 'number';
  return false;
}

/** Форма Action — известный тип, card(s)/slot/links/industries/sale-поля корректны. Никогда не кидает. */
function validateActionShape(action: unknown): ValidationResult {
  if (!isPlainObject(action)) {
    return { ok: false, reason: 'действие должно быть объектом' };
  }
  if (!isString(action.type) || !KNOWN_ACTION_TYPES.has(action.type as Action['type'])) {
    return { ok: false, reason: 'неизвестный тип действия' };
  }

  switch (action.type as Action['type']) {
    case 'pass':
    case 'loan':
      if (!isString(action.card)) return { ok: false, reason: 'card должен быть строкой' };
      return { ok: true };

    case 'scout':
      if (!isArray(action.cards) || action.cards.length !== 3 || !action.cards.every(isString)) {
        return { ok: false, reason: 'cards должен быть массивом из 3 строк' };
      }
      return { ok: true };

    case 'build': {
      if (!isString(action.card)) return { ok: false, reason: 'card должен быть строкой' };
      if (!isString(action.slot) || !SLOTS[action.slot]) return { ok: false, reason: 'указанного слота не существует' };
      if (!isValidIndustry(action.industry)) return { ok: false, reason: 'industry должна быть известной отраслью' };
      if (!isArray(action.coal) || !action.coal.every(isValidCoalSource)) {
        return { ok: false, reason: 'coal должен быть массивом корректных источников угля' };
      }
      if (!isArray(action.iron) || !action.iron.every(isValidIronSource)) {
        return { ok: false, reason: 'iron должен быть массивом корректных источников железа' };
      }
      return { ok: true };
    }

    case 'network': {
      if (!isString(action.card)) return { ok: false, reason: 'card должен быть строкой' };
      if (!isArray(action.links) || action.links.length === 0 || !action.links.every((l) => isString(l) && !!LINKS_BY_ID[l])) {
        return { ok: false, reason: 'links должен быть непустым массивом существующих связей' };
      }
      if (!isArray(action.coal) || !action.coal.every(isValidCoalSource)) {
        return { ok: false, reason: 'coal должен быть массивом корректных источников угля' };
      }
      if (!isArray(action.beer) || !action.beer.every(isValidBeerSource)) {
        return { ok: false, reason: 'beer должен быть массивом корректных источников пива' };
      }
      return { ok: true };
    }

    case 'develop': {
      if (!isString(action.card)) return { ok: false, reason: 'card должен быть строкой' };
      if (!isArray(action.industries) || action.industries.length === 0 || !action.industries.every(isValidIndustry)) {
        return { ok: false, reason: 'industries должен быть непустым массивом известных отраслей' };
      }
      if (!isArray(action.iron) || !action.iron.every(isValidIronSource)) {
        return { ok: false, reason: 'iron должен быть массивом корректных источников железа' };
      }
      return { ok: true };
    }

    case 'sell': {
      if (!isString(action.card)) return { ok: false, reason: 'card должен быть строкой' };
      if (!isArray(action.sales) || action.sales.length === 0) {
        return { ok: false, reason: 'sales должен быть непустым массивом' };
      }
      for (const sale of action.sales) {
        if (!isPlainObject(sale)) return { ok: false, reason: 'некорректная запись продажи' };
        if (!isString(sale.slot) || !SLOTS[sale.slot]) return { ok: false, reason: 'указанного слота не существует' };
        if (!isString(sale.merchant) || !MERCHANT_IDS.has(sale.merchant as MerchantId)) {
          return { ok: false, reason: 'указанного торговца не существует' };
        }
        if (typeof sale.merchantIndex !== 'number') return { ok: false, reason: 'merchantIndex должен быть числом' };
        if (!isArray(sale.beer) || !sale.beer.every(isValidBeerSource)) {
          return { ok: false, reason: 'beer должен быть массивом корректных источников пива' };
        }
        if (sale.developIndustry !== undefined && !isValidIndustry(sale.developIndustry)) {
          return { ok: false, reason: 'developIndustry должна быть известной отраслью' };
        }
      }
      return { ok: true };
    }
  }
}

/**
 * Общие проверки для всех действий (RULES p.6 "Ход игрока"): фаза playing,
 * сейчас ход именно `player`, все указанные карты действительно в его руке,
 * а для scout — три РАЗНЫЕ карты (иначе передать 3 раза одну и ту же карту).
 * Затем — специфичная для действия проверка validateX.
 */
export function validate(state: GameState, player: PlayerId, action: Action): ValidationResult {
  if (state.phase !== 'playing') {
    return { ok: false, reason: 'игра уже завершена' };
  }
  if (state.turnOrder[state.turnIndex] !== player) {
    return { ok: false, reason: 'сейчас не ваш ход' };
  }
  const p = state.players.find((x) => x.id === player);
  if (!p) return { ok: false, reason: 'игрок не найден' };

  // R3: движок ставится сервером перед недоверенными действиями клиента —
  // validate() обязан никогда не кидать. Guard формы + try/catch ниже как
  // подстраховка от любых иных предположений о форме, не покрытых guard'ом.
  const shape = validateActionShape(action);
  if (!shape.ok) return shape;

  const ids = cardIdsOf(action);
  if (action.type === 'scout' && new Set(ids).size !== 3) {
    return { ok: false, reason: 'для разведки нужны 3 разные карты' };
  }
  for (const id of ids) {
    if (!p.hand.some((c) => c.id === id)) {
      return { ok: false, reason: `карта ${id} не в руке` };
    }
  }

  try {
    switch (action.type) {
      case 'pass':
        return validatePass(state, player, action);
      case 'loan':
        return validateLoan(state, player, action);
      case 'scout':
        return validateScout(state, player, action);
      case 'build':
        return validateBuild(state, player, action);
      case 'network':
        return validateNetwork(state, player, action);
      case 'develop':
        return validateDevelop(state, player, action);
      case 'sell':
        return validateSell(state, player, action);
      default: {
        const _exhaustive: never = action;
        return { ok: false, reason: `неизвестный тип действия: ${String((_exhaustive as Action).type)}` };
      }
    }
  } catch (err) {
    return { ok: false, reason: `некорректное действие: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/**
 * validate → applyX → discardCards(картa(ы) действия) → afterAction; все
 * события (включая итоговое {type:'action', ...}) возвращаются и дописываются
 * в state.log ровно один раз, в конце.
 */
export function apply(state: GameState, player: PlayerId, action: Action): { state: GameState; events: GameEvent[] } {
  const result = validate(state, player, action);
  if (!result.ok) throw new Error(result.reason);

  let cur = state;
  let events: GameEvent[];

  switch (action.type) {
    case 'pass': {
      const r = applyPass(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'loan': {
      const r = applyLoan(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'scout': {
      const r = applyScout(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'build': {
      const r = applyBuild(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'network': {
      const r = applyNetwork(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'develop': {
      const r = applyDevelop(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'sell': {
      const r = applySell(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    default: {
      const _exhaustive: never = action;
      throw new Error(`неизвестное действие: ${String(_exhaustive)}`);
    }
  }

  cur = discardCards(cur, player, cardIdsOf(action));

  const after = afterAction(cur);
  cur = after.state;
  events = [...events, ...after.events];

  cur = { ...cur, log: [...cur.log, ...events] };

  return { state: cur, events };
}
