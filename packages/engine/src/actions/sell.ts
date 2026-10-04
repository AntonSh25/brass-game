import type {
  Action,
  GameEvent,
  GameState,
  Industry,
  MerchantBonus,
  PlayerId,
  Sale,
  SellableIndustry,
  ValidationResult,
} from '../types';
import { connected } from '../graph';
import { LOCATIONS, locationOf, MERCHANTS } from '../data/board';
import { INDUSTRY_NAMES, tileDef } from '../data/industries';
import { beerOptions, consumeBeer, flipTile } from '../resources';

type SellAction = Extract<Action, { type: 'sell' }>;

const SELLABLE = new Set<SellableIndustry>(['cotton', 'manufacturer', 'pottery']);

// R7 (final fix wave): русское название торговца для reason (вместо сырого id).
function merchantName(id: string): string {
  return MERCHANTS.find((m) => m.id === id)?.name ?? id;
}

// RULES p.10 "ПРОДАЖА" + "Пивные бонусы": перевернуть свой непроданный
// (неперевёрнутый) жетон текстильной фабрики/мануфактуры/гончарной
// мастерской, соединённый с жетоном коммерсанта, изображающим эту отрасль;
// потратить нужное число бочек пива (см. "Потребление пива", p.8: свои
// пивоварни — где угодно на поле, чужие — только связанные с локацией
// продажи); "если на клетке пива рядом с жетоном коммерсанта, которому вы
// продаёте товары, находится бочка пива, вы можете потратить её ... и
// получить пивной бонус" — т.е. бочка ТОЛЬКО того слота торговца
// (merchant+merchantIndex), которому продаём, а не любая бочка этого
// торговца (у Оксфорда/Глостера/Уоррингтона/Ноттингема по 2 слота — у
// каждого свой жетон сделки и своя клетка пива). Можно повторить действие
// (шаг 5) для нескольких своих жетонов за одно действие продажи — реализовано
// как sales: Sale[], обрабатываемые последовательно.

function applyMerchantBonus(
  state: GameState,
  player: PlayerId,
  bonus: MerchantBonus,
  developIndustry: Industry | undefined,
): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  switch (bonus.kind) {
    case 'money': {
      const players = state.players.map((p) => (p.id === player ? { ...p, money: p.money + bonus.money } : p));
      return { ok: true, state: { ...state, players }, events: [] };
    }
    case 'vp': {
      const players = state.players.map((p) => (p.id === player ? { ...p, vp: p.vp + bonus.vp } : p));
      return { ok: true, state: { ...state, players }, events: [] };
    }
    case 'income': {
      const players = state.players.map((p) =>
        p.id === player ? { ...p, incomePos: Math.min(99, p.incomePos + bonus.steps) } : p,
      );
      return {
        ok: true,
        state: { ...state, players },
        events: [{ type: 'income', player, amount: bonus.steps }],
      };
    }
    case 'develop': {
      // RULES p.10 "Пивные бонусы" — "Модернизация (Глостер): Уберите 1
      // любой жетон предприятия наименьшего уровня со своего планшета
      // игрока" — свободная (без железа) модернизация ровно 1 жетона
      // выбранной (developIndustry) отрасли; те же ограничения, что и у
      // обычной модернизации (canDevelop, непустой стек). Если игрок не
      // выбрал отрасль — бонус просто не используется (не ошибка).
      if (developIndustry === undefined) return { ok: true, state, events: [] };
      const p = state.players.find((x) => x.id === player)!;
      const stack = p.matStack[developIndustry];
      const level = stack[0];
      if (level === undefined) {
        return { ok: false, reason: `у вас не осталось жетонов отрасли «${INDUSTRY_NAMES[developIndustry]}» для бесплатной модернизации` };
      }
      const def = tileDef(developIndustry, level);
      if (!def.canDevelop) {
        return { ok: false, reason: `жетон отрасли «${INDUSTRY_NAMES[developIndustry]}» нельзя развить (символ лампочки)` };
      }
      const players = state.players.map((x) =>
        x.id === player ? { ...x, matStack: { ...x.matStack, [developIndustry]: stack.slice(1) } } : x,
      );
      return { ok: true, state: { ...state, players }, events: [] };
    }
    default: {
      const _exhaustive: never = bonus;
      return _exhaustive;
    }
  }
}

function processSale(
  state: GameState,
  player: PlayerId,
  sale: Sale,
): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  const tile = state.tiles[sale.slot];
  if (!tile) return { ok: false, reason: `в слоте ${sale.slot} нет жетона` };
  if (tile.owner !== player) return { ok: false, reason: `жетон в слоте ${sale.slot} принадлежит другому игроку` };
  if (!SELLABLE.has(tile.industry as SellableIndustry)) {
    return { ok: false, reason: `жетон в слоте ${sale.slot} нельзя продать (не хлопок/мануфактура/керамика)` };
  }
  if (tile.flipped) return { ok: false, reason: `жетон в слоте ${sale.slot} уже продан` };

  const merchantSlots = state.merchants[sale.merchant];
  if (!merchantSlots) return { ok: false, reason: `торговец «${merchantName(sale.merchant)}» не участвует в этой партии` };
  const merchantSlot = merchantSlots[sale.merchantIndex];
  if (!merchantSlot) return { ok: false, reason: `у торговца «${merchantName(sale.merchant)}» нет слота ${sale.merchantIndex}` };
  if (!merchantSlot.tile.accepts.includes(tile.industry as SellableIndustry)) {
    return { ok: false, reason: `торговец «${merchantName(sale.merchant)}» не принимает отрасль «${INDUSTRY_NAMES[tile.industry]}»` };
  }

  const location = locationOf(sale.slot);
  if (!connected(state, location, sale.merchant)) {
    return { ok: false, reason: `локация ${location} не связана с торговцем «${merchantName(sale.merchant)}»` };
  }

  const def = tileDef(tile.industry, tile.level);
  if (sale.beer.length !== def.beerToSell) {
    return { ok: false, reason: `нужно потратить ${def.beerToSell} бочки(у) пива, указано ${sale.beer.length}` };
  }

  // Остаток бочек по каждой доступной пивоварне (RULES: у пивоварни может
  // быть 1 или 2 бочки — в эпоху ж/д produces=2 — и обе можно потратить на
  // одну продажу или распределить по нескольким продажам одного действия).
  // Считаем по остатку, а не по факту использования (как validateCoal/
  // validateIron), иначе пивоварня с 2 бочками не смогла бы отдать обе на
  // sale с beerToSell=2.
  const tileOptions = beerOptions(state, player, [location]);
  const tileRemaining = new Map<string, number>(tileOptions.map((slot) => [slot, state.tiles[slot]!.resources]));
  const usedMerchantSlots = new Set<string>();
  for (const src of sale.beer) {
    if (src.kind === 'tile') {
      const left = tileRemaining.get(src.slot);
      if (left === undefined) {
        return { ok: false, reason: `пивоварня ${src.slot} недоступна для продажи в слоте ${sale.slot}` };
      }
      if (left <= 0) {
        return { ok: false, reason: `в пивоварне ${src.slot} не осталось бочек пива для этой продажи` };
      }
      tileRemaining.set(src.slot, left - 1);
    } else {
      if (src.merchant !== sale.merchant || src.index !== sale.merchantIndex) {
        return { ok: false, reason: 'бочку торговца можно взять только у того торговца, которому вы продаёте' };
      }
      const key = `${src.merchant}-${src.index}`;
      if (usedMerchantSlots.has(key)) {
        return { ok: false, reason: `бочка торговца ${src.merchant}-${src.index} уже использована в этой продаже` };
      }
      const s = state.merchants[src.merchant]?.[src.index];
      if (!s || !s.beer) {
        return { ok: false, reason: `у торговца ${src.merchant} в слоте ${src.index} нет бочки пива` };
      }
      usedMerchantSlots.add(key);
    }
  }

  let cur = state;
  const events: GameEvent[] = [];

  const beerR = consumeBeer(cur, sale.beer);
  cur = beerR.state;
  events.push(...beerR.events);

  const merchantDef = MERCHANTS.find((m) => m.id === sale.merchant)!;
  for (const src of sale.beer) {
    if (src.kind === 'merchant') {
      const bonusR = applyMerchantBonus(cur, player, merchantDef.bonus, sale.developIndustry);
      if (!bonusR.ok) return bonusR;
      cur = bonusR.state;
      events.push(...bonusR.events);
    }
  }

  const flipR = flipTile(cur, sale.slot);
  cur = flipR.state;
  events.push(...flipR.events);

  return { ok: true, state: cur, events };
}

export function processSales(
  state: GameState,
  player: PlayerId,
  sales: Sale[],
): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  let cur = state;
  const events: GameEvent[] = [];
  for (const sale of sales) {
    const r = processSale(cur, player, sale);
    if (!r.ok) return r;
    cur = r.state;
    events.push(...r.events);
  }
  return { ok: true, state: cur, events };
}

/** «хлопковая фабрика из «Бирмингем» → «Оксфорд»» — для текста журнала. */
function describeSale(sale: Sale, state: GameState): string {
  const tile = state.tiles[sale.slot];
  const what = tile ? INDUSTRY_NAMES[tile.industry] : 'товар';
  const loc = LOCATIONS.find((l) => l.id === locationOf(sale.slot))?.name ?? '';
  return `${what} из «${loc}» → «${merchantName(sale.merchant)}»`;
}

export function validateSell(state: GameState, player: PlayerId, action: SellAction): ValidationResult {
  if (action.sales.length === 0) {
    return { ok: false, reason: 'нужно продать хотя бы 1 товар' };
  }
  const slots = action.sales.map((s) => s.slot);
  if (new Set(slots).size !== slots.length) {
    return { ok: false, reason: 'нельзя продать один и тот же жетон дважды за одно действие' };
  }
  const r = processSales(state, player, action.sales);
  if (!r.ok) return r;
  return { ok: true };
}

export function applySell(
  state: GameState,
  player: PlayerId,
  action: SellAction,
): { state: GameState; events: GameEvent[] } {
  const r = processSales(state, player, action.sales);
  if (!r.ok) throw new Error(r.reason);

  const actionEvent: GameEvent = {
    type: 'action',
    player,
    action,
    text: `${player}: продаёт: ${action.sales.map((s) => describeSale(s, state)).join('; ')}`,
  };

  return { state: r.state, events: [actionEvent, ...r.events] };
}
