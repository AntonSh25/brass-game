import type { Industry, TileDef } from '../types';

// Данные жетонов отраслей. Источники (см. task-3-report.md, "Fix round 1"
// для полной сверки по каждой строке):
//  - assets/rendered/tokens/Жетоны-p1..p8.png — фактические физические жетоны
//    (перфокарта, по одному комплекту на цвет игрока). Лицевая сторона
//    (p1,p3,p5,p7) даёт уровень (римская цифра), значок "нельзя развить"
//    (лампочка/запрет) и — для угля/железа — количество кубов ДОБЫЧИ (produces)
//    прямо на жетоне. Это единственный надёжный источник для подсчёта count
//    (сколько физических жетонов данного уровня у ОДНОГО игрока) — считалось
//    по жетонам одного цвета. Оборотная сторона (p2,p4,p6,p8) даёт ОП (чёрный
//    круг), доход (белая стрелка на монетах) и число связей (шестиугольник
//    с 1 или 2 значками ↔), без обрезки по краю страницы.
//  - assets/rendered/mats/Планшет(светлая/тёмная_сторона)_и_жетоны-p1..p4.png —
//    планшет игрока: даёт £-стоимость и стоимость в угле/железе (кубы на
//    ленте слева от жетона) и бирюзовый значок "только эпоха каналов".
//    У части жетонов керамики левая лента (стоимость) обрезана краем скана
//    на обеих сторонах планшета (светлой и тёмной) — эти поля помечены
//    `// UNVERIFIED` и взяты из памяти контролирующего агента.
// RULES: жетоны уровня 1 доступны только в эпоху каналов — подтверждено
// бирюзовым значком на планшете на ровно одном жетоне в каждой отрасли;
// он определяет, какой физический уровень становится игровым level:1
// (см. керамику ниже — печатный номер "V" оказался игровым уровнем 1).

const CANAL_ONLY = ['canal'] as const;
const BOTH_ERAS = ['canal', 'rail'] as const;

export const TILES: Record<Industry, TileDef[]> = {
  cotton: [
    { industry: 'cotton', level: 1, count: 3, cost: { money: 12, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'cotton', level: 2, count: 2, cost: { money: 14, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 2, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 3, count: 3, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 9, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 4, count: 3, cost: { money: 18, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 12, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // produces уровня 1/2 подтверждено кубами на лицевой стороне жетона (2 и 3);
  // уровень 4 = 4 куба (не 5 — перепроверено по жетону, а не по памяти).
  coal: [
    { industry: 'coal', level: 1, count: 1, cost: { money: 5, coal: 0, iron: 0 }, produces: 2, beerToSell: 0, vp: 1, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    // UNVERIFIED: стоимость в железе для уровня 2 — лента жетона обрезана и на
    // светлой, и на тёмной стороне планшета (жетон II начинается ровно на
    // границе страницы p1/p2). iron:0 — по памяти контролирующего агента.
    { industry: 'coal', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 0 }, produces: 3, beerToSell: 0, vp: 2, linkVp: 1, income: 7, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 3, count: 2, cost: { money: 8, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 4, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 4, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  iron: [
    { industry: 'iron', level: 1, count: 1, cost: { money: 5, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 3, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'iron', level: 2, count: 1, cost: { money: 7, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 5, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 3, count: 1, cost: { money: 9, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 7, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 4, count: 1, cost: { money: 12, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 9, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // linkVp у ВСЕХ уровней пивоварни = 2 (двойной значок ↔↔ на обороте жетона
  // подтверждён на всех 4 уровнях, включая I — контролирующий агент прав,
  // в исходном варианте у уровня I ошибочно стояло 1).
  brewery: [
    { industry: 'brewery', level: 1, count: 2, cost: { money: 5, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 4, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'brewery', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 5, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 3, count: 2, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 7, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 4, count: 1, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 10, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // count по уровням пересчитан по фактическим жетонам одного цвета на
  // перфокарте (Жетоны-p1.png, лицевая сторона): 1,2,1,1,2,1,1,2 = 11.
  // linkVp пересчитан по обороту (Жетоны-p2.png): двойной значок только на
  // уровнях 1 и 5, у остальных — одинарный (контроллер предполагал link:0
  // на уровнях 3 и 7 — на жетоне значок связи присутствует и там, всегда
  // одинарный, отметил расхождение).
  manufacturer: [
    { industry: 'manufacturer', level: 1, count: 1, cost: { money: 8, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 2, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'manufacturer', level: 2, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 3, count: 1, cost: { money: 12, coal: 2, iron: 0 }, produces: 0, beerToSell: 0, vp: 4, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 4, count: 1, cost: { money: 8, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 5, count: 2, cost: { money: 16, coal: 1, iron: 0 }, produces: 0, beerToSell: 2, vp: 8, linkVp: 2, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 6, count: 1, cost: { money: 20, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 7, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    // UNVERIFIED beerToSell: жетон не показывает значок пива (только оборот
    // жетона с ОП/доходом/связью); по светлой стороне планшета значка пива
    // не видно (beer:0), контроллер вспоминает beer:1 — не удалось разрешить.
    { industry: 'manufacturer', level: 7, count: 1, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 0, vp: 9, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 8, count: 2, cost: { money: 20, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 11, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // ВАЖНОЕ РАСХОЖДЕНИЕ (см. отчёт, "Fix round 1"): печатный римский номер на
  // жетоне керамики НЕ совпадает с игровым level. Бирюзовый значок "только
  // каналы" найден (дважды, светлая и тёмная сторона планшета) ровно на
  // жетоне с печатным номером "V" (£24, ОП20) — значит именно он game-level 1.
  // Печатные I и III несут значок "нельзя развить" (лампочка/запрет) —
  // подтверждено на перфокарте (Жетоны-p1.png), это game-level 2 и 4 при
  // таком сопоставлении (не 1 и 3, как в первоначальной памяти по брифу).
  // £-стоимость печатных I, II, IV — UNVERIFIED (лента обрезана на обеих
  // сторонах планшета); использованы значения из памяти контролирующего
  // агента (I→£17, IV→£0 отклонено как маловероятное и заменено на ранее
  // прочитанные £14) либо на собственном (менее уверенном) прочтении (II→£8).
  pottery: [
    { industry: 'pottery', level: 1, count: 1, cost: { money: 24, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 20, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true }, // печатный "V"
    // UNVERIFIED cost/coal/iron (печатный "I"): лента обрезана; £17,+1 железо — по памяти контроллера.
    { industry: 'pottery', level: 2, count: 1, cost: { money: 17, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 10, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false }, // печатный "I"
    // UNVERIFIED beerToSell (печатный "II"): по памяти контроллера.
    { industry: 'pottery', level: 3, count: 1, cost: { money: 8, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "II"
    // UNVERIFIED coal (печатный "III"): контроллер вспоминает +2 угля.
    { industry: 'pottery', level: 4, count: 1, cost: { money: 11, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 11, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false }, // печатный "III"
    // UNVERIFIED cost/coal (печатный "IV"): лента обрезана; контроллер вспоминает £0+1 уголь (£0 отклонено как маловероятное, оставлена собственная оценка £14).
    { industry: 'pottery', level: 5, count: 1, cost: { money: 14, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "IV"
  ],
};

export function tileDef(industry: Industry, level: number): TileDef {
  const found = TILES[industry].find((t) => t.level === level);
  if (!found) throw new Error(`нет жетона ${industry} уровня ${level}`);
  return found;
}

// Начальный стек жетонов игрока для отрасли: уровни по возрастанию, каждый
// повторён count раз (первый элемент — жетон, который будет построен следующим).
export function initialMatStack(industry: Industry): number[] {
  const out: number[] = [];
  for (const t of TILES[industry]) {
    for (let i = 0; i < t.count; i++) out.push(t.level);
  }
  return out;
}
