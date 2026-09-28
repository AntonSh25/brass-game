import type { CardDef, Industry, LocationId } from '../types';

// Данные колоды карт (карты локаций и карты индустрий).
// Источники:
//  - assets/rendered/cards/Карты-p1..p8.png (лицевая сторона, 8 страниц по 9
//    карт = 72 карты) — визуальная сверка состава: какие локации/индустрии
//    присутствуют, включая жетон-джокеры (4 wild-location на p5/p7/p8,
//    4 wild-industry на p5/p7/p8 — движок создаёт их сам в rng.ts/setup,
//    здесь не хранятся: 72 - 8 = 64 обычные карты, ровно CARDS.length).
//    Комбинированная карта хлопок/мануфактура опознана по двум значкам
//    (розовое здание фабрики + деревянный ящик) на одной карте: p6 (2 шт.),
//    p7 (4 шт.), p8 (2 шт.) = 8 карт.
//  - assets/rendered/cards/Карты-p9..p11.png — оборотная сторона (три
//    варианта рубашки), карт с новыми данными не содержат.
//  - assets/rendered/hints/Карты_подсказок-p2.png — справочная карта
//    "КОЛИЧЕСТВО КАРТ" даёт ТОЧНОЕ число карт каждой локации/индустрии на
//    2/3/4 игроков (используется как источник истины для minPlayers: она
//    точно воспроизводит 40/54/64 из чек-листа задачи, тогда как попытка
//    прочитать индивидуальный значок числа игроков на каждой из 64 карт по
//    сканам Карты-p1..p8.png дала противоречивый результат из-за разброса
//    выравнивания печатной сетки — карта-подсказка однозначна и проверена
//    построчно).
//  - assets/rendered/rules/Brass._Birmingham_Правила_(rus)-p4.png, раздел
//    "НАЗВАНИЯ ЛОКАЦИЙ": цвет ленты названия города (совпадает с
//    LocationColor из board.ts) определяет, при каком числе игроков карта
//    участвует — "2 игрока: в колоде нет синих (N) и зелёных (O) карт
//    локаций", "3 игрока: нет зелёных (O)", "4 игрока: присутствуют все" —
//    что подтверждается картой-подсказкой (синие локации Leek/Stoke-on-
//    Trent/Stone получают карты только с 3 игроков, зелёные/бирюзовые
//    Belper/Derby — только с 4).

/** [карт при 2 игроках, карт при 3 игроках, карт при 4 игроках] — кумулятивно. */
type CountsByPlayers = readonly [count2: number, count3: number, count4: number];

function expandMinPlayers(counts: CountsByPlayers): (2 | 3 | 4)[] {
  const [c2, c3, c4] = counts;
  const out: (2 | 3 | 4)[] = [];
  for (let i = 0; i < c2; i++) out.push(2);
  for (let i = 0; i < c3 - c2; i++) out.push(3);
  for (let i = 0; i < c4 - c3; i++) out.push(4);
  return out;
}

function locationCards(location: LocationId, counts: CountsByPlayers): CardDef[] {
  return expandMinPlayers(counts).map((minPlayers) => ({ kind: 'location', location, minPlayers }));
}

function industryCards(industries: Industry[], counts: CountsByPlayers): CardDef[] {
  return expandMinPlayers(counts).map((minPlayers) => ({ kind: 'industry', industries, minPlayers }));
}

// Карты локаций: по одной группе на каждый из 20 городов (фермы карт не
// имеют). Числа — [2р, 3р, 4р] кумулятивно, по карте-подсказке.
const LOCATION_CARDS: CardDef[] = [
  ...locationCards('leek', [0, 2, 2]),
  ...locationCards('stoke-on-trent', [0, 3, 3]),
  ...locationCards('stone', [0, 2, 2]),
  ...locationCards('uttoxeter', [0, 1, 2]),
  ...locationCards('belper', [0, 0, 2]),
  ...locationCards('derby', [0, 0, 3]),
  ...locationCards('stafford', [2, 2, 2]),
  ...locationCards('burton-on-trent', [2, 2, 2]),
  ...locationCards('cannock', [2, 2, 2]),
  ...locationCards('tamworth', [1, 1, 1]),
  ...locationCards('walsall', [1, 1, 1]),
  ...locationCards('coalbrookdale', [3, 3, 3]),
  ...locationCards('wolverhampton', [2, 2, 2]),
  ...locationCards('dudley', [2, 2, 2]),
  ...locationCards('kidderminster', [2, 2, 2]),
  ...locationCards('worcester', [2, 2, 2]),
  ...locationCards('birmingham', [3, 3, 3]),
  ...locationCards('coventry', [3, 3, 3]),
  ...locationCards('nuneaton', [1, 1, 1]),
  ...locationCards('redditch', [1, 1, 1]),
];

// Карты индустрий: coal/iron/brewery/pottery — одна индустрия на карте;
// хлопок/мануфактура объединены на одной карте (industries: ['cotton',
// 'manufacturer']), как показано на сканах (см. комментарий выше).
const INDUSTRY_CARDS: CardDef[] = [
  ...industryCards(['iron'], [4, 4, 4]),
  ...industryCards(['coal'], [2, 2, 3]),
  ...industryCards(['pottery'], [2, 2, 3]),
  ...industryCards(['brewery'], [5, 5, 5]),
  ...industryCards(['cotton', 'manufacturer'], [0, 6, 8]),
];

export const CARDS: CardDef[] = [...LOCATION_CARDS, ...INDUSTRY_CARDS];

export function deckFor(players: 2 | 3 | 4): CardDef[] {
  return CARDS.filter((c) => c.minPlayers <= players);
}
