import type { Industry, TileDef } from '../types';

// Данные жетонов отраслей. Источники (см. task-3-report.md, "Fix round 1"
// и "Fix round 2" — там же полная сверка по каждой строке и объяснение
// расхождений):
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
//    ленте слева от жетона). У части жетонов керамики левая лента (стоимость)
//    обрезана краем скана на обеих сторонах планшета — эти поля помечены
//    `// UNVERIFIED` и взяты из памяти контролирующего агента.
//
// RULES p.10 ("Действия" → "Строительство"): полукруглый значок ◐ (бывает
// светло-бирюзовым в иллюстрации к эпохе каналов и тёмно-серым в иллюстрации
// к эпохе ж/д — цвет декоративный, ОБЕ иллюстрации дают дословно одинаковый
// текст правила) НЕ является признаком эпохи. Дословно: «Жетоны предприятий,
// слева от клеток которых на планшете игрока изображён символ ◐, строить
// нельзя. Чтобы убрать эти жетоны (и получить доступ к жетонам более высокого
// уровня), вы должны выполнить действие модернизации.» Это отметка на самом
// ПЛАНШЕТЕ (не на жетоне) конкретной позиции стопки, которую нельзя строить
// напрямую, только модернизировать. У TileDef нет поля под этот механизм
// (types.ts заморожен), и в текущей задаче (данные жетонов) это не требуется
// моделировать — упомянуто здесь как результат проверки по правилам, см.
// task-3-report.md "Fix round 2" за подробностями и почему это отменяет более
// раннюю (ошибочную) гипотезу «эта же иконка = ограничение по эпохе».
// Правил вида «жетон доступен только в эпоху ж/д» в тексте правил НЕ найдено;
// уровень 1 ограничен эпохой каналов только по общему правилу брифа
// (проверяется тестом `TILES[industry][0].eras === ['canal']`) и по RULES p.7
// («Уберите устаревшие предприятия: все жетоны уровня 1 убираются с игрового
// поля в конце эпохи каналов, уровень 2+ остаются»), а не по значку на жетоне.
//
// RULES p.10 ("Продажа", шаг 3): «Потратьте необходимое количество бочек
// пива, указанное в правом верхнем углу жетона предприятия» — с иллюстрацией
// жетона мануфактуры V с обведённым кружком-значком в правом верхнем углу.
// Это подтверждает: маленький значок с 1–2 кружками в правом верхнем углу
// жетонов хлопка/мануфактуры/керамики — beerToSell, а не «зачёркнутый»/
// отключённый индикатор (контроллер подозревал последнее для керамики V и
// мануфактуры VI/VII/VIII — не подтвердилось, это обычный значок пива с 1
// или 2 кружками).

const CANAL_ONLY = ['canal'] as const;
const BOTH_ERAS = ['canal', 'rail'] as const;

export const TILES: Record<Industry, TileDef[]> = {
  cotton: [
    { industry: 'cotton', level: 1, count: 3, cost: { money: 12, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'cotton', level: 2, count: 2, cost: { money: 14, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 2, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 3, count: 3, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 9, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'cotton', level: 4, count: 3, cost: { money: 18, coal: 1, iron: 1 }, produces: 0, beerToSell: 1, vp: 12, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // produces пересчитан тесным кадрированием кубиков прямо на жетоне (лицевая
  // сторона перфокарты): уровень 1 = 2, уровень 2 = 3, уровень 3 = 4,
  // уровень 4 = 5 (сетка 2+3, НЕ 2×2=4 — в предыдущем раунде это было
  // прочитано неверно из-за недостаточного зума; контроллер был прав).
  coal: [
    { industry: 'coal', level: 1, count: 1, cost: { money: 5, coal: 0, iron: 0 }, produces: 2, beerToSell: 0, vp: 1, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    // UNVERIFIED: стоимость в железе для уровня 2 — лента жетона обрезана и на
    // светлой, и на тёмной стороне планшета (жетон II начинается ровно на
    // границе страницы p1/p2). iron:0 — по памяти контролирующего агента.
    { industry: 'coal', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 0 }, produces: 3, beerToSell: 0, vp: 2, linkVp: 1, income: 7, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 3, count: 2, cost: { money: 8, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 4, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 5, beerToSell: 0, vp: 4, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  iron: [
    { industry: 'iron', level: 1, count: 1, cost: { money: 5, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 3, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'iron', level: 2, count: 1, cost: { money: 7, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 5, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 3, count: 1, cost: { money: 9, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 7, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 4, count: 1, cost: { money: 12, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 9, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // linkVp у ВСЕХ уровней пивоварни = 2 (двойной значок ↔↔ на обороте жетона
  // подтверждён на всех 4 уровнях, включая I).
  brewery: [
    { industry: 'brewery', level: 1, count: 2, cost: { money: 5, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 4, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'brewery', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 5, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 3, count: 2, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 7, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 4, count: 1, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 10, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // count по уровням пересчитан по фактическим жетонам одного цвета на
  // перфокарте (Жетоны-p1.png, лицевая сторона): 1,2,1,1,2,1,1,2 = 11.
  // linkVp пересчитан по обороту (Жетоны-p2.png): двойной значок только на
  // уровнях 1 и 5, у остальных — одинарный (значок связи присутствует на
  // каждом жетоне, включая III и VII — не отсутствует, как предполагалось).
  manufacturer: [
    { industry: 'manufacturer', level: 1, count: 1, cost: { money: 8, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 2, income: 5, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'manufacturer', level: 2, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 5, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 3, count: 1, cost: { money: 12, coal: 2, iron: 0 }, produces: 0, beerToSell: 0, vp: 4, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 4, count: 1, cost: { money: 8, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 5, count: 2, cost: { money: 16, coal: 1, iron: 0 }, produces: 0, beerToSell: 2, vp: 8, linkVp: 2, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 6, count: 1, cost: { money: 20, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 7, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    // UNVERIFIED beerToSell: жетон не показывает значок пива на лицевой
    // стороне планшета (beer:0 по этому прочтению); контроллер вспоминает
    // beer:1 — расхождение не разрешено (нет токена с этим значком для
    // перепроверки, см. отчёт).
    { industry: 'manufacturer', level: 7, count: 1, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 0, vp: 9, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 8, count: 2, cost: { money: 20, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 11, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // Ruling (Fix round 2): игровой level = печатная римская цифра на жетоне,
  // как и у остальных отраслей (предыдущий раунд ошибочно переставил "V" на
  // level:1 — полукруглый значок, на основании которого это было сделано,
  // НЕ является признаком эпохи, см. комментарий к RULES p.10 в начале
  // файла). Значки "нельзя развить" (лампочка/запрет), подтверждённые на
  // перфокарте (Жетоны-p1.png) на печатных I и III, — это level:1 и level:3.
  // £-стоимость печатных I, II, IV — UNVERIFIED (лента обрезана на обеих
  // сторонах планшета, светлой и тёмной); использованы значения из памяти
  // контролирующего агента (I→£17,+1 железо; IV→£0 отклонено как
  // маловероятное для Brass и заменено на ранее прочитанную оценку £14)
  // либо собственное менее уверенное прочтение (II→£8).
  pottery: [
    // UNVERIFIED cost/coal/iron (печатный "I"): лента обрезана; £17,+1 железо — по памяти контроллера.
    { industry: 'pottery', level: 1, count: 1, cost: { money: 17, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 10, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: false }, // печатный "I"
    // UNVERIFIED beerToSell (печатный "II"): по памяти контроллера.
    { industry: 'pottery', level: 2, count: 1, cost: { money: 8, coal: 0, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "II"
    // UNVERIFIED coal (печатный "III"): контроллер вспоминает +2 угля.
    { industry: 'pottery', level: 3, count: 1, cost: { money: 11, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 11, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false }, // печатный "III"
    // UNVERIFIED cost/coal (печатный "IV"): лента обрезана; контроллер вспоминает £0+1 уголь (£0 отклонено как маловероятное, оставлена собственная оценка £14).
    { industry: 'pottery', level: 4, count: 1, cost: { money: 14, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "IV"
    { industry: 'pottery', level: 5, count: 1, cost: { money: 24, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 20, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "V" — cost/coal/vp/income/link/beer все подтверждены по планшету (light+dark) и токену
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
