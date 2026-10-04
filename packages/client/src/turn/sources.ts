import { INDUSTRY_NAMES, LOCATIONS, MERCHANTS, ironOptions, legalSales, locationOf } from '@brass/engine';
import type {
  Action,
  BeerSource,
  CoalSource,
  Industry,
  IronSource,
  PlayerView,
  Sale,
} from '@brass/engine';
import { asState, isValid } from './targets';

// Ход кликом: альтернативы для ссылки «изменить» в окне подтверждения.
// Подход общий для всех ресурсов: для каждой позиции черновика (уголь[i],
// железо[i], пиво[i], торговец продажи, отрасль бонуса «развить») перебираем
// все мыслимые замены и оставляем те, при которых `validate` черновика
// проходит. Правила (ближайшая шахта, железо с поля раньше рынка, чужое пиво
// только по связи) остаются в движке — здесь они не дублируются.

export interface Alternative {
  label: string;
  action: Action;
}

export interface Choice {
  key: string;
  /** Что выбирается: «Уголь», «Железо 2», «Пиво (Хлопок)»… */
  label: string;
  /** Текущий выбор: «шахта «Дадли»». */
  current: string;
  alternatives: Alternative[];
}

const ALL_INDUSTRIES: Industry[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];

function locationName(slot: string): string {
  try {
    const id = locationOf(slot);
    return LOCATIONS.find((l) => l.id === id)?.name ?? 'локация';
  } catch {
    return 'локация';
  }
}

function merchantName(id: string): string {
  return MERCHANTS.find((m) => m.id === id)?.name ?? 'торговец';
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Русская подпись источника ресурса (без сырых id). */
export function sourceLabel(view: PlayerView, src: CoalSource | IronSource | BeerSource): string {
  if (src.kind === 'market') return 'рынок';
  if (src.kind === 'merchant') return `бочка торговца «${merchantName(src.merchant)}»`;
  const tile = view.tiles[src.slot];
  const place = `«${locationName(src.slot)}»`;
  switch (tile?.industry) {
    case 'coal':
      return `шахта ${place}`;
    case 'iron':
      return `литейня ${place}`;
    case 'brewery':
      return `пивоварня ${place} (${tile.owner === view.me ? 'своя' : 'чужая'})`;
    default:
      return place;
  }
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function numbered(label: string, index: number, total: number): string {
  return total > 1 ? `${label} ${index + 1}` : label;
}

function tileSources(view: PlayerView, industry: Industry): { kind: 'tile'; slot: string }[] {
  return Object.entries(view.tiles)
    .filter(([, t]) => t.industry === industry && t.resources > 0)
    .map(([slot]) => ({ kind: 'tile' as const, slot }))
    .sort((a, b) => (a.slot < b.slot ? -1 : 1));
}

/**
 * Одна `Choice` на позицию `list[i]`: варианты из `candidates`, отличные от
 * текущего, с которыми `rebuild(newList)` проходит `validate`.
 */
function listChoices<S>(
  view: PlayerView,
  keyPrefix: string,
  label: string,
  list: S[],
  candidates: S[],
  rebuild: (next: S[]) => Action,
  describe: (s: S) => string,
): Choice[] {
  const choices: Choice[] = [];
  list.forEach((current, i) => {
    const alternatives: Alternative[] = [];
    for (const candidate of candidates) {
      if (same(candidate, current)) continue;
      const next = list.map((s, j) => (j === i ? candidate : s));
      const action = rebuild(next);
      if (isValid(view, action).ok) alternatives.push({ label: describe(candidate), action });
    }
    if (alternatives.length > 0) {
      choices.push({ key: `${keyPrefix}${i}`, label: numbered(label, i, list.length), current: describe(current), alternatives });
    }
  });
  return choices;
}

function saleChoices(view: PlayerView, action: Extract<Action, { type: 'sell' }>, j: number): Choice[] {
  const sale = action.sales[j]!;
  const tile = view.tiles[sale.slot];
  const what = tile ? capitalize(INDUSTRY_NAMES[tile.industry]) : 'Товар';
  const withSale = (next: Sale): Action => ({ ...action, sales: action.sales.map((s, k) => (k === j ? next : s)) });
  const choices: Choice[] = [];

  // Торговец: другие продажи того же жетона из legalSales после предыдущих продаж.
  const merchantAlts: Alternative[] = [];
  for (const alt of legalSales(asState(view), view.me, action.sales.slice(0, j))) {
    if (alt.slot !== sale.slot) continue;
    if (alt.merchant === sale.merchant && alt.merchantIndex === sale.merchantIndex) continue;
    const next = withSale(alt);
    if (isValid(view, next).ok) merchantAlts.push({ label: `торговец «${merchantName(alt.merchant)}»`, action: next });
  }
  if (merchantAlts.length > 0) {
    choices.push({
      key: `sale${j}-merchant`,
      label: `Торговец (${what})`,
      current: `торговец «${merchantName(sale.merchant)}»`,
      alternatives: merchantAlts,
    });
  }

  const beerCandidates: BeerSource[] = [
    ...tileSources(view, 'brewery'),
    { kind: 'merchant', merchant: sale.merchant, index: sale.merchantIndex },
  ];
  choices.push(
    ...listChoices(
      view,
      `sale${j}-beer`,
      `Пиво (${what})`,
      sale.beer,
      beerCandidates,
      (beer) => withSale({ ...sale, beer }),
      (s) => sourceLabel(view, s),
    ),
  );

  if (sale.developIndustry !== undefined) {
    const alternatives: Alternative[] = [];
    for (const industry of ALL_INDUSTRIES) {
      if (industry === sale.developIndustry) continue;
      const next = withSale({ ...sale, developIndustry: industry });
      if (isValid(view, next).ok) alternatives.push({ label: capitalize(INDUSTRY_NAMES[industry]), action: next });
    }
    if (alternatives.length > 0) {
      choices.push({
        key: `sale${j}-develop`,
        label: `Бонус «развить» (${what})`,
        current: capitalize(INDUSTRY_NAMES[sale.developIndustry]),
        alternatives,
      });
    }
  }
  return choices;
}

/** Все позиции черновика, у которых есть допустимая альтернатива (пусто — выбирать нечего). */
export function draftChoices(view: PlayerView, draft: Action): Choice[] {
  const describe = (s: CoalSource | IronSource | BeerSource): string => sourceLabel(view, s);
  const coalCandidates: CoalSource[] = [...tileSources(view, 'coal'), { kind: 'market' }];
  const ironCandidates: IronSource[] = ironOptions(asState(view));

  switch (draft.type) {
    case 'build':
      return [
        ...listChoices(view, 'coal', 'Уголь', draft.coal, coalCandidates, (coal) => ({ ...draft, coal }), describe),
        ...listChoices(view, 'iron', 'Железо', draft.iron, ironCandidates, (iron) => ({ ...draft, iron }), describe),
      ];
    case 'network':
      return [
        ...listChoices(view, 'coal', 'Уголь', draft.coal, coalCandidates, (coal) => ({ ...draft, coal }), describe),
        ...listChoices(view, 'beer', 'Пиво', draft.beer, tileSources(view, 'brewery'), (beer) => ({ ...draft, beer }), describe),
      ];
    case 'develop':
      return listChoices(view, 'iron', 'Железо', draft.iron, ironCandidates, (iron) => ({ ...draft, iron }), describe);
    case 'sell':
      return draft.sales.flatMap((_, j) => saleChoices(view, draft, j));
    default:
      return [];
  }
}
