import type { Industry, TileDef } from '../types';

// Данные жетонов отраслей. Источники (см. task-3-report.md, "Fix round 1"
// и "Fix round 2" — там же полная сверка по каждой строке и объяснение
// расхождений; итоговая полная построчная сверка — "Final fix wave" ниже
// и test/data-industries.test.ts, которые пиннуют каждое поле каждого жетона
// против Жетоны-p1.png (фронт: уровень + значок "нельзя развить" на керамике
// I/III + число кубов добычи угля/железа) и Жетоны-p2.png (оборот: ОП,
// доход, число связей ↔ через одинарный/двойной значок в шестиугольнике) и
// планшета light/dark p1/p2 (£-стоимость + кубы угля/железа перед жетоном).
//
// Final fix wave (2026-09-28..29), пересверено пиксельно по каждому полю:
//  - iron III produces 5, iron IV produces 6 (было 4/4) — подтверждено и на
//    Жетоны-p1.png (2+3 и 3+3 кубов на самом жетоне), и по разнице cost на
//    планшете (III/IV money 9/12, coal 1/1, что уже совпадало).
//  - manufacturer VIII cost iron 2 (было 1) — планшет light p2 показывает ДВА
//    оранжевых кубика под кружком £20 у VIII (у VII там же один чёрный +
//    один оранжевый — coal1+iron1, уже верно).
//  - manufacturer III и VII linkVp: ревьюер запросил 0 (было 1), сославшись
//    на "нет значка связи на обороте". Это НЕ подтвердилось — Жетоны-p2.png,
//    ряд с III (нижний правый на VI/V/V/IV/III/II/II) и ряд с VIII/VIII/VII
//    оба чётко показывают ОДИНАРНЫЙ шестиугольник-связь у III и у VII, как и
//    было закодировано. linkVp остаётся 1 у обоих — картинка важнее ревью.
//  - coal level2 iron cost подтверждён = 0 (не обрезан на light p1: полная
//    ленточка "7" видна без кубов вообще) — снят UNVERIFIED.
//  - cotton (все 4 уровня, £-стоимость и кубы) — полностью пересверено на
//    light-mat p1 (столбец cotton IV/III/II/I) и совпадает 1:1 с уже
//    закодированным; никаких изменений.
//  - pottery I/II/III/IV coal/iron остаются UNVERIFIED: лента стоимости этих
//    четырёх жетонов обрезана ОДИНАКОВО на light p1/p2 И на dark p1/p2 (те же
//    координаты разреза на обоих сканах планшета) — подтверждено, что кубы
//    физически не входят ни в один из имеющихся рендеров, а не только в один
//    скан. money (17/0/22/0) и pottery V целиком (24, coal2, iron0) — уже
//    пиксельно подтверждены и совпадают.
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
// RULES p.10 ("Действия" → "Строительство", Fix round 3 — final reading):
// фраза «Жетоны предприятий, слева от клеток которых на планшете игрока
// изображён символ ◐, строить нельзя. Чтобы убрать эти жетоны..., вы должны
// выполнить действие модернизации.» повторяется ДВАЖДЫ на этой странице — один
// раз в подразделе «Строительство в эпоху каналов» (значок там ◑ ТЁМНЫЙ,
// чёрно-белый, без бирюзы) и один раз в подразделе «Строительство в эпоху
// железных дорог» (значок там ◐ БИРЮЗОВЫЙ). Раздел, в котором дан запрет,
// ограничивает область его действия конкретной эпохой (это регулярное правило
// самого Brass: Birmingham про era-locked жетоны, а не «ошибочная гипотеза
// эпохи», как предполагалось в Fix round 2). Итог:
//   - БИРЮЗОВЫЙ значок (в разделе «эпоха ж/д») = строить в эпоху ж/д нельзя →
//     жетон доступен только в эпоху каналов → eras: ['canal'].
//   - ТЁМНЫЙ/серый значок (в разделе «эпоха каналов») = строить в эпоху
//     каналов нельзя → жетон доступен только в эпоху ж/д → eras: ['rail'].
//   - Нет значка → eras: ['canal', 'rail'].
// В обоих случаях, если значок блокирует доступ к жетонам НИЖЕ в стопке,
// игрок должен использовать модернизацию, чтобы убрать жетон и добраться до
// следующего — это не отдельный третий механизм, просто следствие обычного
// правила «строить можно только жетон самого низкого уровня в стопке».
// Значок отсканирован по каждому жетону на светлой стороне планшета
// (см. task-3-report.md "Fix round 3" за полным списком проверенных клеток):
// бирюзовый найден на level:1 КАЖДОЙ отрасли (что также подтверждает RULES
// p.7 — "все жетоны уровня 1 убираются с поля в конце эпохи каналов" —
// естественное следствие того, что строить их в эпоху ж/д и так нельзя);
// тёмный найден ровно на 2 жетонах во всём наборе — пивоварня уровень 4 и
// керамика уровень 5 (печатный "V") — оба eras: ['rail']. Остальные клетки
// (cotton II/III/IV, coal II/III/IV, iron II/III/IV, brewery II/III,
// manufacturer II–VIII) проверены точечно на отсутствие значка; керамика
// уровней 2 и 4 (печатные II/IV) не проверена (их лента стоимости обрезана
// сканом так же, как и сам значок, если он там есть) — оставлены без
// ограничения по эпохе (eras: both) за неимением каких-либо доказательств
// обратного, отмечено в отчёте.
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
    // Final fix wave: подтверждено пиксельно на light-mat p1 (Жетоны/mats,
    // полная неразрезанная лента "£7" без единого кубика) — iron:0 верно.
    { industry: 'coal', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 0 }, produces: 3, beerToSell: 0, vp: 2, linkVp: 1, income: 7, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 3, count: 2, cost: { money: 8, coal: 0, iron: 1 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 6, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'coal', level: 4, count: 2, cost: { money: 10, coal: 0, iron: 1 }, produces: 5, beerToSell: 0, vp: 4, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  iron: [
    { industry: 'iron', level: 1, count: 1, cost: { money: 5, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 3, linkVp: 1, income: 3, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'iron', level: 2, count: 1, cost: { money: 7, coal: 1, iron: 0 }, produces: 4, beerToSell: 0, vp: 5, linkVp: 1, income: 3, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 3, count: 1, cost: { money: 9, coal: 1, iron: 0 }, produces: 5, beerToSell: 0, vp: 7, linkVp: 1, income: 2, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'iron', level: 4, count: 1, cost: { money: 12, coal: 1, iron: 0 }, produces: 6, beerToSell: 0, vp: 9, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // linkVp у ВСЕХ уровней пивоварни = 2 (двойной значок ↔↔ на обороте жетона
  // подтверждён на всех 4 уровнях, включая I).
  brewery: [
    { industry: 'brewery', level: 1, count: 2, cost: { money: 5, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 4, linkVp: 2, income: 4, eras: [...CANAL_ONLY], canDevelop: true },
    { industry: 'brewery', level: 2, count: 2, cost: { money: 7, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 5, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'brewery', level: 3, count: 2, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 7, linkVp: 2, income: 5, eras: [...BOTH_ERAS], canDevelop: true },
    // eras: ['rail'] — тёмный (не бирюзовый) значок подтверждён на планшете
    // под стоимостью этого жетона (Fix round 3); строить в эпоху каналов нельзя.
    { industry: 'brewery', level: 4, count: 1, cost: { money: 9, coal: 0, iron: 1 }, produces: 1, producesRail: 2, beerToSell: 0, vp: 10, linkVp: 2, income: 5, eras: ['rail'], canDevelop: true },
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
    // beerToSell: 0 — Ruling (Review fix round 1): контроллер подтвердил
    // держать собственное прочтение изображения (жетон не показывает значок
    // пива на лицевой стороне планшета), несмотря на более раннюю память
    // контроллера про beer:1.
    { industry: 'manufacturer', level: 7, count: 1, cost: { money: 16, coal: 1, iron: 1 }, produces: 0, beerToSell: 0, vp: 9, linkVp: 1, income: 4, eras: [...BOTH_ERAS], canDevelop: true },
    { industry: 'manufacturer', level: 8, count: 2, cost: { money: 20, coal: 0, iron: 2 }, produces: 0, beerToSell: 1, vp: 11, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true },
  ],
  // Ruling (Fix round 2): игровой level = печатная римская цифра на жетоне,
  // как и у остальных отраслей. Значки "нельзя развить" (лампочка/запрет),
  // подтверждённые на перфокарте (Жетоны-p1.png) на печатных I и III, —
  // это level:1 и level:3.
  // £-стоимость (Review fix round 1): ревьюер перечитал обрезанную колонку
  // стоимости керамики заново на светлой p1/p4 и тёмной p1 — порядок сверху
  // вниз IV=£0, III=£22, II=£0, I=£17 — этим пиксельно подтверждены money
  // печатных I, II, IV (были по памяти контроллера, теперь UNVERIFIED снят
  // с поля money) и ИСПРАВЛЕН печатный III: было £11 (ошибочное собственное
  // прочтение в исходном раунде), стало £22. coal/iron/beerToSell по этим
  // жетонам всё ещё не вычитаны из скана (лента с кубиками ресурсов и/или
  // значок пива не были частью перечитанной колонки) — остаются UNVERIFIED.
  pottery: [
    // UNVERIFIED coal/iron (печатный "I"): кубики ресурсов не видны на
    // перечитанной колонке стоимости; +1 железо — по памяти контроллера.
    // money: £17 — пиксельно подтверждено ревьюером (Review fix round 1).
    // eras: ['canal'] по общему правилу level:1 (бирюзовый значок сам не
    // проверен — тоже на обрезанной ленте, см. отчёт).
    { industry: 'pottery', level: 1, count: 1, cost: { money: 17, coal: 0, iron: 1 }, produces: 0, beerToSell: 1, vp: 10, linkVp: 1, income: 5, eras: [...CANAL_ONLY], canDevelop: false }, // печатный "I"
    // UNVERIFIED coal (печатный "II"): +1 уголь — по памяти
    // контроллера (низкоуровневые жетоны керамики стоят £0+уголь).
    // money: £0 — пиксельно подтверждено ревьюером (Review fix round 1).
    // Final fix wave: beerToSell ИСПРАВЛЕН 1→0 — на Жетоны-p1.png (печатный
    // "II") нет вообще никакого значка пива в правом нижнем углу (в отличие
    // от I/III/IV/V, где значок присутствует), подтверждено пиксельным зумом.
    { industry: 'pottery', level: 2, count: 1, cost: { money: 0, coal: 1, iron: 0 }, produces: 0, beerToSell: 0, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "II"
    // money: £22 — Review fix round 1: ревьюер пиксельно перечитал (было
    // £11, ошибочное прочтение в исходном раунде). UNVERIFIED coal:
    // контроллер вспоминает +2 угля, кубики на перечитанной колонке не видны.
    { industry: 'pottery', level: 3, count: 1, cost: { money: 22, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 11, linkVp: 1, income: 5, eras: [...BOTH_ERAS], canDevelop: false }, // печатный "III"
    // UNVERIFIED coal (печатный "IV"): +1 уголь — по памяти контроллера (см. выше про II).
    // money: £0 — пиксельно подтверждено ревьюером (Review fix round 1).
    { industry: 'pottery', level: 4, count: 1, cost: { money: 0, coal: 1, iron: 0 }, produces: 0, beerToSell: 1, vp: 1, linkVp: 1, income: 1, eras: [...BOTH_ERAS], canDevelop: true }, // печатный "IV"
    // eras: ['rail'] — тёмный (не бирюзовый) значок подтверждён дважды
    // (светлый и тёмный планшет) под стоимостью этого жетона; строить в
    // эпоху каналов нельзя. cost/coal/vp/income/link/beer все подтверждены.
    { industry: 'pottery', level: 5, count: 1, cost: { money: 24, coal: 2, iron: 0 }, produces: 0, beerToSell: 2, vp: 20, linkVp: 1, income: 5, eras: ['rail'], canDevelop: true }, // печатный "V"
  ],
};

// R7 (final fix wave): русские названия отраслей для сообщений об ошибках
// (reason должен быть на русском без сырых id, см. constraints.md) —
// именительный падеж, единственное число.
export const INDUSTRY_NAMES: Record<Industry, string> = {
  cotton: 'хлопковая фабрика',
  manufacturer: 'мануфактура',
  pottery: 'гончарная мастерская',
  coal: 'угольная шахта',
  iron: 'литейный завод',
  brewery: 'пивоварня',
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
