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
  type CoalSource,
  type IronSource,
  type LinkId,
  type PlayerId,
  type PlayerView,
  type SlotId,
} from '@brass/engine';
import { romanNumeral } from './format';

// Панель действий (Task 6): чистая логика группировки/описания ходов из
// `legalActions`, вынесена из `ActionPanel.tsx`, чтобы покрыть тестами без
// рендеринга React (см. test/actions.test.ts, тот же принцип, что и
// hud/format.ts).
//
// Отклонение от буквальной сигнатуры из брифа задачи (`groupActions(actions:
// Action[]): ActionMenu`): описания вариантов (`label`) обязаны быть
// русскими и без сырых id (см. constraints.md), а для этого describeAction
// нужен `view` (названия локаций/торговцев, цены рынков, следующий уровень
// жетона из matStack). Поэтому groupActions тоже принимает `view` вторым
// параметром — единственный способ построить `label` каждого варианта на
// месте, не заставляя `ActionPanel` дублировать эту логику.

export interface ActionTarget {
  slot?: SlotId;
  links?: LinkId[];
}

export interface ActionOption {
  key: string;
  label: string;
  target?: ActionTarget;
  action: Action;
}

export interface ActionGroup {
  type: Action['type'];
  label: string;
  options: ActionOption[];
}

/** `ActionMenu` — массив групп по типу действия, порядок = TYPE_ORDER ниже (пустые группы опущены). */
export type ActionMenu = ActionGroup[];

const TYPE_LABEL: Record<Action['type'], string> = {
  build: 'Строить',
  network: 'Сеть',
  develop: 'Развивать',
  sell: 'Продать',
  loan: 'Заём',
  scout: 'Разведка',
  pass: 'Пас',
};

/** Порядок вкладок панели действий — слева направо. */
export const ACTION_TYPE_ORDER: Action['type'][] = [
  'build',
  'network',
  'develop',
  'sell',
  'loan',
  'scout',
  'pass',
];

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

/** Русское описание действия без сырых латинских id — используется и как `label` варианта в меню, и отдельно (подтверждение хода). */
export function describeAction(action: Action, view: PlayerView): string {
  switch (action.type) {
    case 'build': {
      const industryName = capitalize(INDUSTRY_NAMES[action.industry]);
      const location = locationName(action.slot);
      const me = view.players.find((p) => p.id === view.me);
      const level = me?.matStack[action.industry]?.[0];
      if (level === undefined) {
        // Не должно случаться для по-настоящему легального действия — запасной вариант без цены.
        return `Построить «${industryName}» в «${location}»`;
      }
      const def = tileDef(action.industry, level);
      const coal = coalMarketCost(view, action.coal);
      const iron = ironMarketCost(view, action.iron);
      const total = def.cost.money + coal + iron;
      const notes: string[] = [];
      if (action.coal.some((s) => s.kind === 'market')) notes.push('уголь с рынка');
      if (action.iron.some((s) => s.kind === 'market')) notes.push('железо с рынка');
      const note = notes.length > 0 ? ` (${notes.join(', ')})` : '';
      return `Построить «${industryName}» (${romanNumeral(level)}) в «${location}» за £${total}${note}`;
    }

    case 'network': {
      const names = action.links.map((id) => {
        const def = LINKS_BY_ID[id];
        return def ? `${nodeName(def.a)}—${nodeName(def.b)}` : id;
      });
      if (view.era === 'canal') {
        return `Проложить канал ${names[0] ?? ''} за £3`;
      }
      const coal = coalMarketCost(view, action.coal);
      const total = (action.links.length === 1 ? 5 : 15) + coal;
      const note = action.coal.some((s) => s.kind === 'market') ? ' (уголь с рынка)' : '';
      return action.links.length === 1
        ? `Проложить ж/д ${names[0] ?? ''} за £${total}${note}`
        : `Проложить 2 ж/д (${names.join(', ')}) за £${total}${note}`;
    }

    case 'develop': {
      const names = action.industries.map((i) => capitalize(INDUSTRY_NAMES[i])).join(', ');
      const iron = ironMarketCost(view, action.iron);
      const note = action.iron.some((s) => s.kind === 'market') ? ' (железо с рынка)' : '';
      const costPart = iron > 0 ? ` за £${iron}${note}` : '';
      return `Модернизировать: ${names}${costPart}`;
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
      return parts.length > 0 ? `Продать: ${parts.join('; ')}` : 'Продать';
    }

    case 'loan':
      return 'Взять заём: +£30 (доход −3 шага по шкале)';

    case 'scout':
      return 'Разведка: сбросить 3 карты, взять джокер-локацию и джокер-отрасль';

    case 'pass':
      return 'Пас (сбросить карту без действия)';

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

/** Уникальный (в пределах одного `legalActions`) ключ действия для React-списков — без него варианты одного типа неотличимы. */
function actionKey(action: Action): string {
  switch (action.type) {
    case 'build':
      return `build:${action.card}:${action.slot}:${action.industry}`;
    case 'network':
      return `network:${action.card}:${action.links.join('+')}`;
    case 'develop':
      return `develop:${action.card}:${action.industries.join('+')}`;
    case 'sell':
      return `sell:${action.card}:${action.sales.map((s) => `${s.slot}|${s.merchant}|${s.merchantIndex}`).join('+')}`;
    case 'loan':
      return `loan:${action.card}`;
    case 'scout':
      return `scout:${action.cards.join('+')}`;
    case 'pass':
      return `pass:${action.card}`;
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

/** Цель подсветки на 3D-поле для варианта действия (см. Board.tsx/highlight); develop/loan/scout/pass целей не имеют. */
function actionTarget(action: Action): ActionTarget | undefined {
  switch (action.type) {
    case 'build':
      return { slot: action.slot };
    case 'network':
      return { links: action.links };
    case 'sell':
      return action.sales[0] ? { slot: action.sales[0].slot } : undefined;
    default:
      return undefined;
  }
}

function compareOptions(a: ActionOption, b: ActionOption): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/**
 * Группирует плоский список `legalActions(...)` по типу действия для вкладок
 * панели (см. ACTION_TYPE_ORDER): внутри группы `build` варианты
 * отсортированы по картe/слоту (соседние — одна и та же карта), внутри
 * `network` — по набору связей. Пустые группы (тип без легальных вариантов
 * в этом ходу) не включаются в результат.
 */
export function groupActions(actions: Action[], view: PlayerView): ActionMenu {
  const buckets = new Map<Action['type'], ActionOption[]>();
  for (const action of actions) {
    const option: ActionOption = {
      key: actionKey(action),
      label: describeAction(action, view),
      target: actionTarget(action),
      action,
    };
    const list = buckets.get(action.type);
    if (list) list.push(option);
    else buckets.set(action.type, [option]);
  }

  const menu: ActionMenu = [];
  for (const type of ACTION_TYPE_ORDER) {
    const options = buckets.get(type);
    if (!options || options.length === 0) continue;
    options.sort(compareOptions);
    menu.push({ type, label: TYPE_LABEL[type], options });
  }
  return menu;
}

/**
 * Итоговое ранжирование игроков (используется, когда `view.phase ===
 * 'finished'`, т.к. посчитанного `score` в `PlayerView` нет — см. решение
 * контроллера в брифе задачи): по очкам победы, при равенстве — по уровню
 * дохода, при новом равенстве — по деньгам. Не переисчисляет реальный подсчёт
 * очков движка (era.ts `score`) — только порядок для отображения «Итог».
 */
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
