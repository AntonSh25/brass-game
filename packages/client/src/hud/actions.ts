import {
  INDUSTRY_NAMES,
  LINKS_BY_ID,
  LOCATIONS,
  MERCHANTS,
  coalBuyCost,
  incomeLevel,
  ironBuyCost,
  locationOf,
  tileDef,
  type Action,
  type Card,
  type CardId,
  type CoalSource,
  type IronSource,
  type PlayerId,
  type PlayerView,
  type SlotId,
} from '@brass/engine';
import { cardLabel, romanNumeral } from './format';

// Описания ходов по-русски (без сырых id) для окна подтверждения хода и
// итоговое ранжирование — чистые функции, покрытые test/actions.test.ts без
// рендеринга React (тот же принцип, что и hud/format.ts).

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Русское название узла сети (локация или торговец) по его id — используется описанием связей. */
function nodeName(id: string): string {
  const loc = LOCATIONS.find((l) => l.id === id);
  if (loc) return loc.name;
  const merchant = MERCHANTS.find((m) => m.id === id);
  return merchant ? merchant.name : id;
}

function locationName(slot: SlotId): string {
  try {
    const locId = locationOf(slot);
    return LOCATIONS.find((l) => l.id === locId)?.name ?? locId;
  } catch {
    return slot;
  }
}

/** Стоимость покупки угля с рынка по источникам действия (£0, если весь уголь — с шахт), рынок рассчитывается пошагово как в движке (consumeCoal). */
function coalMarketCost(view: PlayerView, sources: CoalSource[]): number {
  let market = view.coalMarket;
  let total = 0;
  for (const src of sources) {
    if (src.kind === 'market') {
      total += coalBuyCost(market, 1);
      market = Math.max(0, market - 1);
    }
  }
  return total;
}

/** Аналог coalMarketCost для железа. */
function ironMarketCost(view: PlayerView, sources: IronSource[]): number {
  let market = view.ironMarket;
  let total = 0;
  for (const src of sources) {
    if (src.kind === 'market') {
      total += ironBuyCost(market, 1);
      market = Math.max(0, market - 1);
    }
  }
  return total;
}

/**
 * Карта из своей же руки по id (единственная рука, видная во `view` — см.
 * `viewFor`/`PlayerView`: чужие `hand` всегда `null`, `me` знает свою руку
 * ровно потому, что действие построено из его же `legalActions`).
 */
function findOwnCard(view: PlayerView, cardId: CardId): Card | undefined {
  const me = view.players.find((p) => p.id === view.me);
  return me?.hand?.find((c) => c.id === cardId);
}

/**
 * Суффикс «— карта «<название>»» — без него варианты одного типа,
 * сыгранные разными картами руки на одну и ту же цель (например, два
 * разных `pass`/`loan`, по одному на каждую карту руки), в панели
 * показывают ОДИНАКОВЫЙ текст и неотличимы для игрока (Review fix round 1,
 * finding 1). Карта должна быть в своей руке для легального действия —
 * отсутствие (не должно случаться) просто опускает суффикс, а не ломает
 * описание.
 */
function playedCardSuffix(view: PlayerView, cardId: CardId): string {
  const card = findOwnCard(view, cardId);
  return card ? ` — карта «${cardLabel(card)}»` : '';
}

/** Аналог playedCardSuffix для `scout` (3 карты сбрасываются одним действием). */
function playedCardsSuffix(view: PlayerView, cardIds: readonly CardId[]): string {
  const labels = cardIds
    .map((id) => findOwnCard(view, id))
    .filter((c): c is Card => c !== undefined)
    .map((c) => `«${cardLabel(c)}»`);
  return labels.length > 0 ? ` — карты ${labels.join(', ')}` : '';
}

/** Русское описание действия без сырых латинских id — используется и как `label` варианта в меню, и отдельно (подтверждение хода). */
export function describeAction(action: Action, view: PlayerView): string {
  switch (action.type) {
    case 'build': {
      const industryName = capitalize(INDUSTRY_NAMES[action.industry]);
      const location = locationName(action.slot);
      const me = view.players.find((p) => p.id === view.me);
      const level = me?.matStack[action.industry]?.[0];
      const cardSuffix = playedCardSuffix(view, action.card);
      if (level === undefined) {
        // Не должно случаться для по-настоящему легального действия — запасной вариант без цены.
        return `Построить «${industryName}» в «${location}»${cardSuffix}`;
      }
      const def = tileDef(action.industry, level);
      const coal = coalMarketCost(view, action.coal);
      const iron = ironMarketCost(view, action.iron);
      const total = def.cost.money + coal + iron;
      const notes: string[] = [];
      if (action.coal.some((s) => s.kind === 'market')) notes.push('уголь с рынка');
      if (action.iron.some((s) => s.kind === 'market')) notes.push('железо с рынка');
      const note = notes.length > 0 ? ` (${notes.join(', ')})` : '';
      const existing = view.tiles[action.slot];
      if (existing) {
        // Перестройка: старый жетон уходит с поля (свой — вместе с его будущими
        // ОП за эпоху; чужой — только угольная шахта/литейный завод).
        const whose = existing.owner === view.me ? 'старый жетон' : 'жетон соперника';
        return `Перестроить «${industryName}» ${romanNumeral(existing.level)} → ${romanNumeral(level)} в «${location}» за £${total}${note} — ${whose} снимается с поля${cardSuffix}`;
      }
      return `Построить «${industryName}» (${romanNumeral(level)}) в «${location}» за £${total}${note}${cardSuffix}`;
    }

    case 'network': {
      const names = action.links.map((id) => {
        const def = LINKS_BY_ID[id];
        return def ? `${nodeName(def.a)}—${nodeName(def.b)}` : id;
      });
      const cardSuffix = playedCardSuffix(view, action.card);
      if (view.era === 'canal') {
        return `Проложить канал ${names[0] ?? ''} за £3${cardSuffix}`;
      }
      const coal = coalMarketCost(view, action.coal);
      const total = (action.links.length === 1 ? 5 : 15) + coal;
      const note = action.coal.some((s) => s.kind === 'market') ? ' (уголь с рынка)' : '';
      return action.links.length === 1
        ? `Проложить ж/д ${names[0] ?? ''} за £${total}${note}${cardSuffix}`
        : `Проложить 2 ж/д (${names.join(', ')}) за £${total}${note}${cardSuffix}`;
    }

    case 'develop': {
      const names = action.industries.map((i) => capitalize(INDUSTRY_NAMES[i])).join(', ');
      const iron = ironMarketCost(view, action.iron);
      const note = action.iron.some((s) => s.kind === 'market') ? ' (железо с рынка)' : '';
      const costPart = iron > 0 ? ` за £${iron}${note}` : '';
      return `Модернизировать: ${names}${costPart}${playedCardSuffix(view, action.card)}`;
    }

    case 'sell': {
      const parts = action.sales.map((sale) => {
        const tile = view.tiles[sale.slot];
        const industryName = tile ? capitalize(INDUSTRY_NAMES[tile.industry]) : 'товар';
        const merchant = MERCHANTS.find((m) => m.id === sale.merchant);
        const merchantName = merchant ? merchant.name : sale.merchant;
        const note = sale.beer.some((b) => b.kind === 'merchant') ? ' (+пиво у торговца)' : '';
        return `Продать «${industryName}» в «${merchantName}»${note}`;
      });
      const sellCardSuffix = playedCardSuffix(view, action.card);
      return parts.length > 0
        ? `Продать: ${parts.join('; ')}${sellCardSuffix}`
        : `Продать${sellCardSuffix}`;
    }

    case 'loan':
      return `Взять заём: +£30 (доход −3 шага по шкале)${playedCardSuffix(view, action.card)}`;

    case 'scout':
      return `Разведка: сбросить 3 карты, взять джокер-локацию и джокер-отрасль${playedCardsSuffix(view, action.cards)}`;

    case 'pass':
      return `Пас (сбросить карту без действия)${playedCardSuffix(view, action.card)}`;

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

/**
 * Итоговое ранжирование игроков (используется, когда `view.phase ===
 * 'finished'`, т.к. посчитанного `score` в `PlayerView` нет — см. решение
 * контроллера в брифе задачи): по очкам победы, при равенстве — по уровню
 * дохода, при новом равенстве — по деньгам. Не переисчисляет реальный подсчёт
 * очков движка (era.ts `score`) — только порядок для отображения «Итог».
 */
/**
 * Заголовок панели действий (M9, final-fix-brief.md): «Итог» после
 * завершения партии, иначе «Действия» — чистая функция, вынесенная именно
 * затем, чтобы это правило было проверяемо юнит-тестом без рендеринга
 * `ActionPanel` (см. test/actions.test.ts).
 */
export function actionPanelTitle(phase: PlayerView['phase']): string {
  return phase === 'finished' ? 'Итог' : 'Действия';
}

export function rankPlayers(view: PlayerView): PlayerId[] {
  return [...view.players]
    .sort((a, b) => {
      if (b.vp !== a.vp) return b.vp - a.vp;
      const incomeA = incomeLevel(a.incomePos);
      const incomeB = incomeLevel(b.incomePos);
      if (incomeB !== incomeA) return incomeB - incomeA;
      return b.money - a.money;
    })
    .map((p) => p.id);
}
