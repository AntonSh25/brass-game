# Brass Online — План 1: каркас + движок правил

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pnpm-монорепо и пакет `@brass/engine` — полный движок правил Brass: Birmingham на чистом TS, покрытый тестами, включая fuzz-прогон целых партий на 2/3/4 игрока.

**Architecture:** Движок — набор чистых функций над неизменяемым `GameState` (сидированный ГСЧ, никаких `Date`/`Math.random`). Статические данные игры (поле, жетоны, карты, торговцы, шкалы) лежат в `src/data/` и извлекаются из отрендеренных PDF/JPG. Каждое действие — отдельный модуль `validate*/apply*`; общий граф связности — в `graph.ts`.

**Tech Stack:** Node ≥ 20, pnpm 9, TypeScript 5 (strict), Vitest 2, Python 3 + PyMuPDF (только для рендера ассетов).

**Spec:** `docs/superpowers/specs/2026-09-28-brass-online-mvp-design.md` (этот план покрывает §3, §4, этапы M0–M2 из §8). Планы 2 (сервер + ассеты) и 3 (3D-клиент) пишутся после ревью этого.

## Global Constraints

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`; пакет `@brass/engine` — **0 runtime-зависимостей**.
- Внутри движка запрещены `Math.random`, `Date`, I/O. Случайность — только через `rng.ts` с состоянием в `GameState.rng`.
- Функции движка не мутируют входной `state` (тестируется `deepFreeze`).
- Все сообщения об ошибках (`reason`) и названия в данных — **на русском**, id — латиница kebab-case (`birmingham`, `stoke-on-trent`).
- Источник истины для правил — `assets/rendered/rules/*.png` (рендер PDF правил). Если память/этот план расходится с правилами — **правила побеждают**, расхождение фиксируется комментарием `// RULES p.N:` и сообщается в отчёте задачи.
- 2–4 игрока. Стартовые деньги £17, стартовая позиция дохода 10 (уровень 0), рука 8 карт.
- Команда проверки для каждой задачи: `pnpm -r test` и `pnpm -r typecheck` зелёные.

## Review Focus

1. **Колода кончилась** — в эпоху ж/д игроки доигрывают руку без добора; конец эпохи наступает, когда у всех пустые руки и колода пуста. Тест в Task 12.
2. **Нехватка денег при отрицательном доходе** — игрок с £0 и доходом −3 обязан продать жетоны (половина стоимости, вниз), иначе теряет ОП; деньги не уходят ниже 0. Тест в Task 8.
3. **Пустой рынок** — покупка угля при пустом рынке стоит £8/куб, железа £6/куб, без ограничения; продажа шахтой на полный рынок — просто не продаёт. Тесты в Tasks 3 и 7.
4. **Первый ход без сети** — игрок без жетонов и связей может строить по карте отрасли где угодно и класть связь где угодно. Тесты в Tasks 9 и 11.
5. **Одинаковые карты в руке** — у карт уникальные instance-id; сброс одной «Бирмингем» не удаляет вторую. Тест в Task 8.

---

## Файловая структура

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, .gitignore, .prettierrc
assets/                         ← сюда переезжают исходные PDF/JPG из корня
assets/rendered/{rules,cards,mats,tokens,coins,hints,board}/*.png   (генерируется, в git)
tools/render-assets/render.py   ← PDF→PNG 200dpi, поле→1/2 размера + тайлы
packages/engine/
  package.json, tsconfig.json
  src/index.ts          публичный API (реэкспорт)
  src/types.ts          все типы (Task 2)
  src/rng.ts            mulberry32 + shuffle
  src/data/industries.ts   жетоны отраслей
  src/data/tracks.ts       шкала дохода, рынки
  src/data/board.ts        города, слоты, фермы, торговцы, связи
  src/data/cards.ts        колода, джокеры
  src/data/merchantTiles.ts жетоны торговцев
  src/setup.ts          createGame
  src/view.ts           viewFor
  src/graph.ts          сеть игрока, связность, ближайший уголь, связь с торговцем
  src/resources.ts      потребление угля/железа/пива, рынки, flipTile
  src/turn.ts           конец действия/хода/раунда, доход, порядок хода
  src/actions/{pass,loan,scout,build,network,develop,sell}.ts
  src/era.ts            конец эпохи, подсчёт, конец игры
  src/legal.ts          legalActions
  src/engine.ts         validate / apply (диспетчер)
  test/*.test.ts        по файлу на модуль + fuzz.test.ts
  test/helpers.ts       фабрики состояний для тестов
```

---

### Task 1: Каркас монорепо + рендер ассетов

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.prettierrc`, `packages/engine/{package.json,tsconfig.json,src/index.ts}`, `packages/engine/test/smoke.test.ts`, `tools/render-assets/render.py`, `tools/render-assets/requirements.txt`
- Modify: `.gitignore` (добавить `coverage/`, `.venv/`)
- Move: все `*.pdf`, `*.jpg` из корня → `assets/` (обычный `mv`)

**Interfaces:**
- Produces: workspace-пакет `@brass/engine` (`"main": "src/index.ts"`, `"type": "module"`), скрипты `test` (`vitest run`) и `typecheck` (`tsc --noEmit`); PNG в `assets/rendered/`.

- [ ] **Step 1: Проверить окружение.** `node -v` (≥20), `pnpm -v` (если нет: `corepack enable && corepack prepare pnpm@9 --activate`), `python3 -m venv .venv`.
- [ ] **Step 2: Корневые файлы.**

`package.json`:
```json
{ "name": "brass-online", "private": true, "packageManager": "pnpm@9.12.0",
  "scripts": { "test": "pnpm -r test", "typecheck": "pnpm -r typecheck" },
  "devDependencies": { "typescript": "^5.6.0", "vitest": "^2.1.0", "prettier": "^3.3.0" } }
```
`pnpm-workspace.yaml`: `packages: ["packages/*"]`

`tsconfig.base.json`:
```json
{ "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
  "strict": true, "noUncheckedIndexedAccess": true,
  "esModuleInterop": true, "skipLibCheck": true, "resolveJsonModule": true, "isolatedModules": true } }
```
`.prettierrc`: `{ "singleQuote": true, "semi": true, "printWidth": 100 }`

- [ ] **Step 3: Пакет engine.** `packages/engine/package.json`: `{"name":"@brass/engine","version":"0.0.0","type":"module","main":"src/index.ts","scripts":{"test":"vitest run","typecheck":"tsc --noEmit"}}`; `tsconfig.json`: `{ "extends": "../../tsconfig.base.json", "include": ["src", "test"] }`; `src/index.ts`: `export const ENGINE_VERSION = 1;`
- [ ] **Step 4: Smoke-тест** `test/smoke.test.ts`:
```ts
import { expect, test } from 'vitest';
import { ENGINE_VERSION } from '../src/index';
test('engine loads', () => expect(ENGINE_VERSION).toBe(1));
```
Run: `pnpm install && pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5: render.py** — рендерит каждую страницу каждого PDF из `assets/` в 200 dpi → `assets/rendered/<группа>/<имя>-p<N>.png`; поля JPG → `assets/rendered/board/{light,dark}.png` (2244×2244) + нарезка светлого поля в исходном разрешении на 3×3 тайла `light-r{0..2}c{0..2}.png` (для чтения мелких деталей).
```python
import fitz, pathlib
from PIL import Image
SRC = pathlib.Path('assets'); OUT = SRC / 'rendered'
GROUPS = [('Карты подсказок','hints'),('Карты','cards'),('Планшет','mats'),('Жетоны','tokens'),('Монеты','coins'),('Правила','rules')]
def group(name): return next(g for k, g in GROUPS if k in name)
for pdf in SRC.glob('*.pdf'):
    g = OUT / group(pdf.stem); g.mkdir(parents=True, exist_ok=True)
    slug = pdf.stem.replace(' ', '_')
    for i, page in enumerate(fitz.open(pdf)):
        page.get_pixmap(dpi=200).save(g / f'{slug}-p{i+1}.png')
b = OUT / 'board'; b.mkdir(parents=True, exist_ok=True)
for jpg, name in [('Игровое поле светлая сторона целиком.jpg','light'),('Игровое поле тёмная сторона целиком.jpg','dark')]:
    im = Image.open(SRC / jpg); im.resize((2244, 2244)).save(b / f'{name}.png')
    if name == 'light':
        s = im.width // 3
        for r in range(3):
            for c in range(3):
                im.crop((c*s, r*s, (c+1)*s, (r+1)*s)).save(b / f'light-r{r}c{c}.png')
```
`requirements.txt`: `pymupdf` и `pillow` (по строке). Run: `.venv/bin/pip install -r tools/render-assets/requirements.txt && .venv/bin/python tools/render-assets/render.py && ls -R assets/rendered | head -50` → PNG на месте.
- [ ] **Step 6: Commit** `git add -A && git commit -m "chore: monorepo scaffold, engine package, asset renderer"` (исходники ~64 МБ коммитим — закрытый проект).

---

### Task 2: Типы и ГСЧ

**Files:**
- Create: `packages/engine/src/types.ts`, `packages/engine/src/rng.ts`, `packages/engine/test/rng.test.ts`
- Modify: `packages/engine/src/index.ts` (`export * from './types'`)

**Interfaces:**
- Produces: все типы ниже (используются каждой следующей задачей, **не переименовывать**); `nextRandom(rng: RngState): [number, RngState]`, `shuffle<T>(arr: readonly T[], rng: RngState): [T[], RngState]`.

- [ ] **Step 1: `types.ts` — ровно это содержимое:**
```ts
export type Era = 'canal' | 'rail';
export type Industry = 'cotton' | 'manufacturer' | 'pottery' | 'coal' | 'iron' | 'brewery';
export type SellableIndustry = 'cotton' | 'manufacturer' | 'pottery';
export type PlayerId = string;
export type LocationId = string;   // 'birmingham', 'farm-cannock', ...
export type MerchantId = 'warrington' | 'nottingham' | 'shrewsbury' | 'oxford' | 'gloucester';
export type NodeId = LocationId | MerchantId;
export type SlotId = string;       // `${locationId}-${index}`, например 'birmingham-0'
export type LinkId = string;       // `${a}--${b}` (a < b лексикографически)
export type CardId = string;       // уникальный экземпляр: 'c0'..'c63', 'wl0'..'wl3', 'wi0'..'wi3'
export type LocationColor = 'blue' | 'teal' | 'red' | 'yellow' | 'purple';

// ---------- статические данные ----------
export interface TileDef {
  industry: Industry; level: number; count: number;          // count = жетонов этого уровня на планшете
  cost: { money: number; coal: number; iron: number };
  produces: number;            // кубы угля/железа; для пивоварни — бочки в эпоху каналов
  producesRail?: number;       // только пивоварня: бочки в эпоху ж/д
  beerToSell: number;          // только sellable, иначе 0
  vp: number; linkVp: number; income: number;  // income = шаги по шкале дохода при переворачивании
  eras: Era[];                 // в каких эпохах можно строить
  canDevelop: boolean;         // false для жетонов с лампочкой
}
export interface SlotDef { id: SlotId; location: LocationId; industries: Industry[] }
export interface LocationDef {
  id: LocationId; name: string; kind: 'town' | 'farm';
  color: LocationColor | null;  // null для ферм
  slots: SlotDef[];
}
export type MerchantBonus =
  | { kind: 'develop' } | { kind: 'income'; steps: number } | { kind: 'vp'; vp: number } | { kind: 'money'; money: number };
export interface MerchantDef {
  id: MerchantId; name: string; minPlayers: 2 | 3 | 4;
  slots: number;               // сколько жетонов торговца/бочек
  bonus: MerchantBonus; linkVp: number;
}
export interface LinkDef { id: LinkId; a: NodeId; b: NodeId; canal: boolean; rail: boolean }
export type CardDef =
  | { kind: 'location'; location: LocationId; minPlayers: 2 | 3 | 4 }
  | { kind: 'industry'; industries: Industry[]; minPlayers: 2 | 3 | 4 }; // хлопок/мануфактура — одна карта с двумя
export interface MerchantTileDef { accepts: SellableIndustry[]; minPlayers: 2 | 3 | 4 } // [] = пустой жетон

// ---------- состояние ----------
export interface RngState { seed: number }
export type Card =
  | { id: CardId; kind: 'location'; location: LocationId }
  | { id: CardId; kind: 'industry'; industries: Industry[] }
  | { id: CardId; kind: 'wild-location' }
  | { id: CardId; kind: 'wild-industry' };
export interface PlacedTile {
  owner: PlayerId; industry: Industry; level: number; flipped: boolean;
  resources: number;           // кубы угля/железа или бочки пива на жетоне
}
export interface MerchantSlotState { tile: MerchantTileDef; beer: boolean }
export interface PlayerState {
  id: PlayerId; money: number; spentThisRound: number; incomePos: number; vp: number;
  hand: Card[];
  matStack: Record<Industry, number[]>; // уровни оставшихся жетонов, первым — следующий к постройке; напр. coal: [1,2,2,3,3,4,4]
  hasBuiltOrLinked: boolean;
}
export interface GameState {
  version: 1;
  players: PlayerState[];      // порядок мест за столом
  turnOrder: PlayerId[];       // порядок текущего раунда
  turnIndex: number;           // чей ход в turnOrder
  actionsLeft: number;
  era: Era; round: number;     // round считается с 1 в каждой эпохе
  deck: Card[]; discard: Card[];
  wildLocations: Card[]; wildIndustries: Card[];
  tiles: Record<SlotId, PlacedTile>;
  links: Record<LinkId, PlayerId>;
  coalMarket: number;          // кубов на рынке угля (0..14)
  ironMarket: number;          // кубов на рынке железа (0..10)
  merchants: Partial<Record<MerchantId, MerchantSlotState[]>>; // только участвующие по числу игроков
  phase: 'playing' | 'finished';
  rng: RngState;
  log: GameEvent[];
}

// ---------- ходы ----------
export type CoalSource = { kind: 'tile'; slot: SlotId } | { kind: 'market' };
export type IronSource = { kind: 'tile'; slot: SlotId } | { kind: 'market' };
export type BeerSource = { kind: 'tile'; slot: SlotId } | { kind: 'merchant'; merchant: MerchantId; index: number };
export interface Sale {
  slot: SlotId; merchant: MerchantId; merchantIndex: number;
  beer: BeerSource[];
  developIndustry?: Industry;  // выбор для бонуса Глостера (develop)
}
export type Action =
  | { type: 'build'; card: CardId; slot: SlotId; industry: Industry; coal: CoalSource[]; iron: IronSource[] }
  | { type: 'network'; card: CardId; links: LinkId[]; coal: CoalSource[]; beer: BeerSource[] }
  | { type: 'develop'; card: CardId; industries: Industry[]; iron: IronSource[] }
  | { type: 'sell'; card: CardId; sales: Sale[] }
  | { type: 'loan'; card: CardId }
  | { type: 'scout'; cards: [CardId, CardId, CardId] }
  | { type: 'pass'; card: CardId };

export type GameEvent =
  | { type: 'action'; player: PlayerId; action: Action; text: string }
  | { type: 'resource-moved'; resource: 'coal' | 'iron' | 'beer'; from: string; to: string; count: number }
  | { type: 'tile-flipped'; slot: SlotId }
  | { type: 'income'; player: PlayerId; amount: number }
  | { type: 'round-end'; era: Era; round: number; turnOrder: PlayerId[] }
  | { type: 'era-end'; era: Era; vp: Record<PlayerId, number> }
  | { type: 'game-end'; ranking: PlayerId[] };

export type ValidationResult = { ok: true } | { ok: false; reason: string };

export interface PlayerView extends Omit<GameState, 'deck' | 'players' | 'rng'> {
  me: PlayerId;
  deckCount: number;
  players: (Omit<PlayerState, 'hand'> & { hand: Card[] | null; handCount: number })[]; // чужие hand = null
}
```
- [ ] **Step 2: Тест ГСЧ** `test/rng.test.ts`:
```ts
import { expect, test } from 'vitest';
import { nextRandom, shuffle } from '../src/rng';
test('детерминирован', () => {
  const [a] = nextRandom({ seed: 42 }); const [b] = nextRandom({ seed: 42 });
  expect(a).toBe(b); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThan(1);
});
test('shuffle — перестановка и не мутирует вход', () => {
  const src = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
  const [out, rng2] = shuffle(src, { seed: 7 });
  expect([...out].sort()).toEqual([...src]);
  expect(rng2.seed).not.toBe(7);
  expect(shuffle(src, { seed: 7 })[0]).toEqual(out);
});
```
Run → FAIL (нет модуля).
- [ ] **Step 3: `rng.ts`** — mulberry32:
```ts
import type { RngState } from './types';
export function nextRandom(rng: RngState): [number, RngState] {
  const seed = (rng.seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, { seed }];
}
export function shuffle<T>(arr: readonly T[], rng: RngState): [T[], RngState] {
  const out = [...arr]; let r = rng;
  for (let i = out.length - 1; i > 0; i--) {
    let x: number; [x, r] = nextRandom(r);
    const j = Math.floor(x * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return [out, r];
}
```
- [ ] **Step 4:** `pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(engine): core types and seeded rng`.

---

### Task 3: Данные — жетоны отраслей и шкалы

**Files:**
- Create: `src/data/industries.ts`, `src/data/tracks.ts`, `test/data-industries.test.ts`

**Interfaces:**
- Produces: `TILES: Record<Industry, TileDef[]>` (по возрастанию level); `tileDef(ind, level): TileDef`; `initialMatStack(ind): number[]`; `incomeLevel(pos: number): number`; `maxPosForLevel(level: number): number`; `COAL_PRICES` (длина 14, индекс 0 = самая дешёвая ячейка); `IRON_PRICES` (длина 10); `COAL_EMPTY_PRICE = 8`; `IRON_EMPTY_PRICE = 6`; `INITIAL_COAL = 13`; `INITIAL_IRON = 8`; `coalBuyCost(market, n): number`, `coalSellIncome(market, n): { sold: number; money: number }`, `ironBuyCost`, `ironSellIncome` — те же сигнатуры.

- [ ] **Step 1: Извлечь данные.** Открой `assets/rendered/mats/*светлая*` (все страницы) и таблицу жетонов в `assets/rendered/rules/`. Для каждого жетона: стоимость, уголь, железо, выход, пиво для продажи, ОП, ОП за связь, доход, значки эпохи, лампочка. Ориентир по памяти (**картинка важнее**): хлопок 11 жетонов (ур. 1×3, 2×2, 3×3, 4×3), уголь 7 (1×1, 2×2, 3×2, 4×2), железо 4 (по 1), пивоварня 7 (1×2, 2×2, 3×2, 4×1), мануфактура 11 (8 уровней), керамика 5 (5 уровней, лампочки на ур. 1 и 3). Все жетоны ур. 1 — только эпоха каналов.
- [ ] **Step 2: Тесты** `test/data-industries.test.ts`:
```ts
import { describe, expect, test } from 'vitest';
import { TILES, tileDef, initialMatStack } from '../src/data/industries';
import { incomeLevel, maxPosForLevel, COAL_PRICES, IRON_PRICES, coalBuyCost, coalSellIncome, ironBuyCost } from '../src/data/tracks';
describe('жетоны', () => {
  test('уровни строго по возрастанию и count > 0', () => {
    for (const list of Object.values(TILES)) list.forEach((t, i) => {
      expect(t.count).toBeGreaterThan(0); if (i) expect(t.level).toBe(list[i - 1]!.level + 1);
    });
  });
  test('количество жетонов', () => {
    const n = (i: keyof typeof TILES) => TILES[i].reduce((s, t) => s + t.count, 0);
    expect([n('cotton'), n('coal'), n('iron'), n('brewery'), n('manufacturer'), n('pottery')])
      .toEqual([11, 7, 4, 7, 11, 5]);
  });
  test('ур. 1 только каналы', () => { for (const l of Object.values(TILES)) expect(l[0]!.eras).toEqual(['canal']); });
  test('пивоварня: 1 бочка в каналы, 2 в ж/д', () => {
    for (const t of TILES.brewery) { expect(t.produces).toBe(1); expect(t.producesRail).toBe(2); }
  });
  test('initialMatStack', () => expect(initialMatStack('coal')).toEqual([1, 2, 2, 3, 3, 4, 4]));
  test('tileDef', () => expect(tileDef('iron', 1).industry).toBe('iron'));
});
describe('шкала дохода', () => {
  test.each([[0, -10], [10, 0], [11, 1], [12, 1], [13, 2], [30, 10], [31, 11], [33, 11], [60, 20], [61, 21], [64, 21], [96, 29], [97, 30], [99, 30]])(
    'pos %i → level %i', (p, l) => expect(incomeLevel(p)).toBe(l));
  test('maxPosForLevel', () => { expect(maxPosForLevel(0)).toBe(10); expect(maxPosForLevel(1)).toBe(12); expect(maxPosForLevel(-10)).toBe(0); });
});
describe('рынки', () => {
  test('цены', () => {
    expect(COAL_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    expect(IRON_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  // market = число кубов; кубы занимают самые ДОРОГИЕ ячейки; покупается самый дешёвый из имеющихся
  test('покупка угля', () => {
    expect(coalBuyCost(13, 2)).toBe(1 + 2);
    expect(coalBuyCost(1, 2)).toBe(7 + 8);   // последний куб £7, дальше из запаса £8
    expect(coalBuyCost(0, 3)).toBe(24);
  });
  test('продажа угля в рынок: сначала самая дорогая свободная ячейка', () => {
    expect(coalSellIncome(13, 3)).toEqual({ sold: 1, money: 1 });
    expect(coalSellIncome(14, 2)).toEqual({ sold: 0, money: 0 });
    expect(coalSellIncome(10, 2)).toEqual({ sold: 2, money: 4 });
  });
  test('железо при пустом рынке £6', () => expect(ironBuyCost(0, 2)).toBe(12));
});
```
Run → FAIL.
- [ ] **Step 3: Реализация.** `industries.ts` — литерал `TILES`; `initialMatStack` разворачивает count по уровням. `tracks.ts`: `incomeLevel`: pos≤10 → pos−10; ≤30 → ceil((pos−10)/2); ≤60 → 10+ceil((pos−30)/3); ≤96 → 20+ceil((pos−60)/4); иначе 30. `maxPosForLevel` — наибольшая позиция с данным уровнем. Рынок из N ячеек с `m` кубами: кубы занимают ячейки `[N−m, N)`; покупка берёт ячейку `N−m` (при `m=0` — цена EMPTY), `m--`; продажа кладёт в ячейку `N−m−1`, получает её цену, `m++`, пока `m < N`. Общий хелпер `makeMarket(prices, emptyPrice)` + обёртки coal*/iron*.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5: Commit** `feat(engine): industry tiles and tracks data`.

---

### Task 4: Данные — поле (города, слоты, фермы, торговцы, связи)

**Files:**
- Create: `src/data/board.ts`, `test/data-board.test.ts`

**Interfaces:**
- Produces: `LOCATIONS: LocationDef[]`, `MERCHANTS: MerchantDef[]`, `LINKS: LinkDef[]`, `SLOTS: Record<SlotId, SlotDef>`, `LINKS_BY_ID: Record<LinkId, LinkDef>`, `locationOf(slot: SlotId): LocationId`, `linkId(a: NodeId, b: NodeId): LinkId`.

- [ ] **Step 1: Извлечь данные** из `assets/rendered/board/light-r*c*.png` (крупно) и `light.png` (общий вид). Города (20): Бирмингем(4 слота), Ковентри(3), Нанитон(2), Реддитч(2), Вустер(2), Киддерминстер(2), Дадли(2), Вулвергемптон(2), Уолсолл(2), Каннок(2), Тамуэрт(2), Бертон-апон-Трент(2), Стаффорд(2), Стоун(2), Сток-он-Трент(3), Лик(2), Аттоксетер(2), Дерби(3), Белпер(3), Колбрукдейл(3) — **проверь по картинке количество и значки каждого слота**. 2 фермы-пивоварни (1 слот brewery): `farm-cannock` (у Каннока) и `farm-kidderminster` (у Киддерминстера). Торговцы: Уоррингтон (3+ игроков, 2 слота, +£5), Ноттингем (4 игрока, 2 слота, +3 ОП), Шрусбери (2+, 1 слот, +4 ОП), Оксфорд (2+, 2 слота, +2 дохода), Глостер (2+, 2 слота, develop) — сверь с полем и правилами; `linkVp` торговца — значок у торговца. Связи: каждая дорожка на поле; `canal`/`rail` по типу пути. Цвет города — по плашке названия.
- [ ] **Step 2: Тесты целостности:**
```ts
import { expect, test } from 'vitest';
import { LOCATIONS, MERCHANTS, LINKS, SLOTS, linkId } from '../src/data/board';
const nodes = new Set<string>([...LOCATIONS.map(l => l.id), ...MERCHANTS.map(m => m.id)]);
test('20 городов + 2 фермы, 5 торговцев', () => {
  expect(LOCATIONS.filter(l => l.kind === 'town')).toHaveLength(20);
  expect(LOCATIONS.filter(l => l.kind === 'farm')).toHaveLength(2);
  expect(MERCHANTS).toHaveLength(5);
});
test('связи ссылаются на существующие узлы, без дублей, хотя бы один тип', () => {
  const ids = new Set<string>();
  for (const l of LINKS) {
    expect(nodes.has(l.a) && nodes.has(l.b)).toBe(true);
    expect(l.id).toBe(linkId(l.a, l.b)); expect(ids.has(l.id)).toBe(false); ids.add(l.id);
    expect(l.canal || l.rail).toBe(true);
  }
});
test('граф связен (по всем связям)', () => {
  const adj = new Map<string, string[]>();
  for (const l of LINKS) { adj.set(l.a, [...(adj.get(l.a) ?? []), l.b]); adj.set(l.b, [...(adj.get(l.b) ?? []), l.a]); }
  const seen = new Set(['birmingham']); const q = ['birmingham'];
  while (q.length) for (const n of adj.get(q.pop()!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  expect(seen.size).toBe(nodes.size);
});
test('слоты: id по шаблону, фермы — только brewery', () => {
  for (const loc of LOCATIONS) loc.slots.forEach((s, i) => {
    expect(s.id).toBe(`${loc.id}-${i}`); expect(SLOTS[s.id]).toBe(s); expect(s.industries.length).toBeGreaterThan(0);
    if (loc.kind === 'farm') expect(s.industries).toEqual(['brewery']);
  });
  expect(LOCATIONS.find(l => l.id === 'birmingham')!.slots).toHaveLength(4);
});
```
- [ ] **Step 3: Реализация** — литералы данных; `linkId` сортирует концы; `SLOTS`, `LINKS_BY_ID` строятся из литералов.
- [ ] **Step 4:** PASS. **Дополнительно**: выведи в отчёт задачи таблицу «город → слоты» и список связей — контролёр сверит с полем.
- [ ] **Step 5: Commit** `feat(engine): board data`.

---

### Task 5: Данные — карты и жетоны торговцев

**Files:**
- Create: `src/data/cards.ts`, `src/data/merchantTiles.ts`, `test/data-cards.test.ts`

**Interfaces:**
- Consumes: `LOCATIONS`, `MERCHANTS` (Task 4).
- Produces: `CARDS: CardDef[]`, `deckFor(players: 2|3|4): CardDef[]`; в `merchantTiles.ts`: `MERCHANT_TILES: MerchantTileDef[]`, `merchantTilesFor(players)`, `merchantsFor(players): MerchantDef[]`.

- [ ] **Step 1: Извлечь** из `assets/rendered/cards/*` (значки числа игроков на картах), `assets/rendered/tokens/*` (жетоны торговцев со значками 2/3/4) и страницы подготовки в `assets/rendered/rules/`.
- [ ] **Step 2: Тесты:**
```ts
import { expect, test } from 'vitest';
import { CARDS, deckFor } from '../src/data/cards';
import { MERCHANT_TILES, merchantTilesFor, merchantsFor } from '../src/data/merchantTiles';
import { LOCATIONS } from '../src/data/board';
test('размер колоды по числу игроков', () => {
  expect(CARDS).toHaveLength(64);
  expect(deckFor(2)).toHaveLength(40); expect(deckFor(3)).toHaveLength(54); expect(deckFor(4)).toHaveLength(64);
});
test('карты локаций только для городов (не ферм)', () => {
  const towns = new Set(LOCATIONS.filter(l => l.kind === 'town').map(l => l.id));
  for (const c of CARDS) if (c.kind === 'location') expect(towns.has(c.location)).toBe(true);
});
test('торговцы: число жетонов = числу слотов участвующих торговцев', () => {
  for (const p of [2, 3, 4] as const)
    expect(merchantTilesFor(p)).toHaveLength(merchantsFor(p).reduce((s, m) => s + m.slots, 0));
  expect(MERCHANT_TILES).toHaveLength(9);
});
```
Если числа из правил (40/54/64, 9) не совпадают — правила побеждают: поправь тест и сообщи.
- [ ] **Step 3: Реализация.** Хлопок/мануфактура — одна карта `industries: ['cotton','manufacturer']`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(engine): cards and merchant tiles data`.

---

### Task 6: createGame, viewFor, тестовые хелперы

**Files:**
- Create: `src/setup.ts`, `src/view.ts`, `test/helpers.ts`, `test/setup.test.ts`
- Modify: `src/index.ts` (экспорт `createGame`, `viewFor`)

**Interfaces:**
- Consumes: данные Tasks 3–5, `shuffle`.
- Produces: `createGame(playerIds: PlayerId[], seed: number): GameState`; `viewFor(state, me): PlayerView`; `test/helpers.ts`: `deepFreeze<T>(x: T): T`, `game(n = 2, seed = 1): GameState` (игроки `p0..p{n-1}`), `withHand(state, player, cards: Card[]): GameState`, `withTile(state, slot, tile: PlacedTile): GameState` (также помечает владельца `hasBuiltOrLinked`), `withLink(state, link, owner): GameState` (то же), `patchPlayer(state, id, patch: Partial<PlayerState>): GameState`, `card(kind: Card['kind'], value?: string | Industry[]): Card` — уникальные id `t0, t1, …`.

- [ ] **Step 1: Тесты:**
```ts
import { expect, test } from 'vitest';
import { createGame } from '../src/setup';
import { viewFor } from '../src/view';
import { deepFreeze } from './helpers';
test('старт на 3 игрока', () => {
  const s = createGame(['a', 'b', 'c'], 1);
  expect(s.players.map(p => [p.money, p.incomePos, p.hand.length])).toEqual([[17, 10, 8], [17, 10, 8], [17, 10, 8]]);
  expect(s.era).toBe('canal'); expect(s.round).toBe(1); expect(s.actionsLeft).toBe(1);
  expect(s.coalMarket).toBe(13); expect(s.ironMarket).toBe(8);
  expect(s.wildLocations).toHaveLength(4); expect(s.wildIndustries).toHaveLength(4);
  expect(s.deck.length + s.discard.length).toBe(54 - 24); // + карты, убранные при подготовке по правилам — поправь по rules
  expect(Object.keys(s.merchants).sort()).toEqual(['gloucester', 'oxford', 'shrewsbury', 'warrington']);
});
test('уникальные id карт', () => {
  const s = createGame(['a', 'b', 'c', 'd'], 5);
  const ids = [...s.deck, ...s.discard, ...s.players.flatMap(p => p.hand), ...s.wildLocations, ...s.wildIndustries].map(c => c.id);
  expect(new Set(ids).size).toBe(ids.length);
});
test('детерминированность', () => expect(createGame(['a', 'b'], 9)).toEqual(createGame(['a', 'b'], 9)));
test('viewFor скрывает чужие руки и колоду', () => {
  const s = deepFreeze(createGame(['a', 'b'], 3));
  const v = viewFor(s, 'a');
  expect(v.players[0]!.hand).toHaveLength(8); expect(v.players[1]!.hand).toBeNull();
  expect(v.players[1]!.handCount).toBe(8); expect('deck' in v).toBe(false); expect('rng' in v).toBe(false);
  expect(v.deckCount).toBe(s.deck.length);
});
```
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Реализация.** Колода `deckFor(n)` → карты с id `c{i}` → shuffle; подготовка по странице правил (сколько карт убрать лицом вниз), раздать по 8; начальный `turnOrder` — shuffle игроков; `actionsLeft = 1`; торговцы: shuffle `merchantTilesFor(n)` по слотам `merchantsFor(n)`, `beer` — по правилам подготовки (вероятно `accepts.length > 0`); `matStack` из `initialMatStack`; `coalMarket=13`, `ironMarket=8`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(engine): game setup and player view`.

---

### Task 7: Граф и ресурсы

**Files:**
- Create: `src/graph.ts`, `src/resources.ts`, `test/graph.test.ts`, `test/resources.test.ts`

**Interfaces:**
- Consumes: `LINKS`, `SLOTS`, `LOCATIONS`, market helpers (Task 3), helpers (Task 6).
- Produces:
  - `playerNetwork(state, player): Set<NodeId>` — локации с жетонами игрока + оба конца его связей.
  - `isInNetwork(state, player, location): boolean`
  - `connected(state, from: NodeId, to: NodeId): boolean` — по всем построенным связям (любых игроков).
  - `distances(state, from: NodeId[]): Map<NodeId, number>` — мульти-источниковый BFS по построенным связям.
  - `connectedToAnyMerchant(state, from: NodeId[]): boolean` — к торговцу, участвующему в партии.
  - `coalOptions(state, at: NodeId[]): { closest: SlotId[]; distance: number } | null` — непустые угольные жетоны, связанные с `at`, на минимальном расстоянии.
  - `validateCoal(state, at: NodeId[], sources: CoalSource[], need: number): ValidationResult` — `sources.length === need`; кубы берутся по возрастанию расстояния (при равенстве — выбор игрока); рынок — только если связанных шахт с кубами не осталось и `connectedToAnyMerchant(at)`.
  - `validateIron(state, sources: IronSource[], need): ValidationResult` — любые железные заводы с кубами (связь не нужна); рынок — только если железа на поле нет.
  - `consumeCoal/consumeIron(state, sources): { state; cost: number; events: GameEvent[] }` — снимает кубы/покупает с рынка; опустевший жетон → `flipTile`.
  - `beerOptions(state, player, at: NodeId[]): SlotId[]` — свои непустые пивоварни где угодно + чужие, связанные с `at`.
  - `consumeBeer(state, sources: BeerSource[]): { state; events }`.
  - `flipTile(state, slot): { state; events }` — `flipped=true`, владелец `incomePos += income` (макс 99).

- [ ] **Step 1: Тесты** (id связей — подставь реальные из `board.ts`; ниже предполагаются `birmingham--walsall` и `cannock--walsall`):
```ts
import { expect, test } from 'vitest';
import { game, withLink, withTile } from './helpers';
import { playerNetwork, coalOptions, connectedToAnyMerchant } from '../src/graph';
import { validateCoal, validateIron, consumeCoal } from '../src/resources';
const coalTile = (owner: string, resources: number) => ({ owner, industry: 'coal' as const, level: 1, flipped: false, resources });
test('сеть = жетоны + концы связей', () => {
  let s = game(2); s = withLink(s, 'birmingham--walsall', 'p0');
  expect([...playerNetwork(s, 'p0')].sort()).toEqual(['birmingham', 'walsall']);
  expect(playerNetwork(s, 'p1').size).toBe(0);
});
test('ближайшая шахта — по числу связей, дальше — по порядку', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p1'); s = withLink(s, 'cannock--walsall', 'p1');
  s = withTile(s, 'walsall-0', coalTile('p1', 2)); s = withTile(s, 'cannock-0', coalTile('p1', 2));
  expect(coalOptions(s, ['birmingham'])).toEqual({ closest: ['walsall-0'], distance: 1 });
  expect(validateCoal(s, ['birmingham'], [{ kind: 'tile', slot: 'cannock-0' }], 1).ok).toBe(false);
  expect(validateCoal(s, ['birmingham'], [{ kind: 'tile', slot: 'walsall-0' }], 1).ok).toBe(true);
  const three = [{ kind: 'tile', slot: 'walsall-0' }, { kind: 'tile', slot: 'walsall-0' }, { kind: 'tile', slot: 'cannock-0' }] as const;
  expect(validateCoal(s, ['birmingham'], [...three], 3).ok).toBe(true);
});
test('уголь с рынка только при связи с торговцем', () => {
  const s = game(2);
  expect(connectedToAnyMerchant(s, ['birmingham'])).toBe(false);
  expect(validateCoal(s, ['birmingham'], [{ kind: 'market' }], 1).ok).toBe(false);
});
test('железо с рынка при пустом поле — без связи', () => {
  expect(validateIron(game(2), [{ kind: 'market' }], 1).ok).toBe(true);
});
test('опустевшая шахта переворачивается и даёт доход', () => {
  let s = game(2); s = withTile(s, 'walsall-0', coalTile('p0', 1));
  const r = consumeCoal(s, [{ kind: 'tile', slot: 'walsall-0' }]);
  expect(r.state.tiles['walsall-0']!.flipped).toBe(true);
  expect(r.state.players[0]!.incomePos).toBeGreaterThan(10); expect(r.cost).toBe(0);
});
```
`resources.test.ts`: при `coalMarket = 0` покупка 2 кубов → `cost = 16`, `coalMarket` остаётся 0 (Review Focus 3); `beerOptions` — своя пивоварня вне связи видна, чужая вне связи — нет.
- [ ] **Step 2–4:** FAIL → реализация → PASS. Рыночная покупка только возвращает `cost`; списание денег делает экшен.
- [ ] **Step 5: Commit** `feat(engine): network graph and resource sourcing`.

---

### Task 8: Ход, раунд, доход; действия pass, loan, scout

**Files:**
- Create: `src/turn.ts`, `src/era.ts` (заглушка), `src/actions/pass.ts`, `src/actions/loan.ts`, `src/actions/scout.ts`, `src/engine.ts`, `test/turn.test.ts`, `test/simple-actions.test.ts`
- Modify: `src/index.ts` (экспорт `validate`, `apply`)

**Interfaces:**
- Produces:
  - `validate(state, player, action): ValidationResult` — общие проверки (фаза `playing`, чей ход, карты в руке, у scout 3 разные карты), затем `validateX`.
  - `apply(state, player, action): { state; events }` — бросает `Error(reason)` при невалидном; `applyX` → `discardCards` → `afterAction`; события пишет и в `state.log`.
  - Модули действий экспортируют `validateX(state, player, action)` и `applyX(state, player, action): { state; events }` (карту не сбрасывают).
  - `turn.ts`: `discardCards(state, player, ids: CardId[]): GameState` (джокеры возвращаются в свои стопки, остальные — в `discard`), `spend(state, player, amount): GameState` (money −, spentThisRound +), `afterAction(state): { state; events }`, `endRound(state): { state; events }`, `payIncome(state, player): { state; events }`.
  - `era.ts`: `isEraOver(state): boolean` (колода пуста и у всех пустые руки) и заглушка `endEra(state): { state; events }` с `throw new Error('not implemented')` — заменяется в Task 12.
- [ ] **Step 1: Тесты:**
```ts
// turn.test.ts
import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { game, patchPlayer } from './helpers';
import { payIncome } from '../src/turn';
import type { GameState } from '../src/types';
const handCard = (s: GameState, p: string, i = 0) => s.players.find(x => x.id === p)!.hand[i]!.id;
test('не твой ход', () => {
  const s = game(2); const other = s.turnOrder[1]!;
  expect(validate(s, other, { type: 'pass', card: handCard(s, other) })).toMatchObject({ ok: false });
});
test('первый раунд — 1 действие, ход переходит, рука добирается до 8', () => {
  const s = game(2); const p = s.turnOrder[0]!;
  const { state } = apply(s, p, { type: 'pass', card: handCard(s, p) });
  expect(state.turnOrder[state.turnIndex]).not.toBe(p);
  expect(state.players.find(x => x.id === p)!.hand).toHaveLength(8);
});
test('порядок следующего раунда — по потраченным деньгам, при равенстве сохраняется', () => {
  let s = game(3); const [a, b, c] = s.turnOrder as [string, string, string];
  s = apply(s, a, { type: 'pass', card: handCard(s, a) }).state;
  s = apply(s, b, { type: 'pass', card: handCard(s, b) }).state;
  s = patchPlayer(s, a, { spentThisRound: 5 });
  s = apply(s, c, { type: 'pass', card: handCard(s, c) }).state;
  expect(s.turnOrder).toEqual([b, c, a]); expect(s.round).toBe(2); expect(s.actionsLeft).toBe(2);
  expect(s.players.every(p => p.spentThisRound === 0)).toBe(true);
});
test('отрицательный доход без денег и жетонов: деньги не в минус, теряются ОП', () => {
  let s = game(2);
  s = patchPlayer(s, 'p0', { money: 0, incomePos: 7, vp: 10 }); // уровень −3
  const r = payIncome(s, 'p0').state.players[0]!;
  expect(r.money).toBe(0); expect(r.vp).toBe(7);
});
```
`simple-actions.test.ts` — отдельные `test` на: loan (+£30, `incomePos` → `maxPosForLevel(level − 3)`; при уровне < −7 запрещено); scout (сброс 3 карт, +1 `wild-location` +1 `wild-industry`, стопки джокеров уменьшаются; запрет при джокере в руке; запрет при <3 картах); pass; **одинаковые карты** — `withHand` с двумя картами `card('location','birmingham')`, pass одной → вторая осталась (Review Focus 5); нехватка денег при доходе с жетоном на поле — жетон продаётся за `floor(cost.money/2)`.
- [ ] **Step 2–4:** FAIL → реализация → PASS. `afterAction`: `actionsLeft--`; при 0 — добор до 8 (пока есть колода), `turnIndex++`, `actionsLeft = (era==='canal' && round===1) ? 1 : 2`; игроки с пустой рукой пропускаются; после последнего в `turnOrder` → `endRound`: если `isEraOver` → `endEra`, иначе доход всем, новый порядок (стабильная сортировка по `spentThisRound`), `round++`, сброс `spentThisRound`. Нехватка при доходе: продавать жетоны игрока (движок выбирает самый дешёвый по `cost.money`), выручка `floor(cost.money/2)`, пока долг не покрыт; остаток → −1 ОП за £1, ОП не ниже 0.
- [ ] **Step 5: Commit** `feat(engine): turn flow, income, pass/loan/scout`.

---

### Task 9: Действие «Строить» (без надстройки)

**Files:**
- Create: `src/actions/build.ts`, `test/build.test.ts`
- Modify: `src/engine.ts` (диспетчер `build`)

**Interfaces:**
- Consumes: `graph.ts`, `resources.ts`, `spend`, `flipTile`, `TILES`, `SLOTS`, `coalSellIncome/ironSellIncome`.
- Produces: `validateBuild`, `applyBuild`; `nextTileLevel(player: PlayerState, industry): number | null`.

- [ ] **Step 1: Тесты** — каждый отдельным `test`, состояния через хелперы:
  1. Карта `location birmingham` → можно в `birmingham-*` вне сети; в другом городе — `{ ok:false }`.
  2. Карта `industry ['coal']`, у игрока `hasBuiltOrLinked=false` → можно в любом слоте с coal (Review Focus 4); с жетоном в Бирмингеме — только в `playerNetwork`.
  3. Не та отрасль → нельзя. `wild-location` = любой город (фермы — по правилам); `wild-industry` = любая отрасль, в своей сети.
  4. Каналы: второй свой жетон в городе → нельзя; ж/д → можно.
  5. Строится только `nextTileLevel`; жетон без текущей эпохи в `eras` → нельзя.
  6. Слот не допускает отрасль → нельзя; слот занят → нельзя (надстройка — Task 10).
  7. Денег не хватает (включая покупку ресурсов с рынка) → нельзя.
  8. Угольная шахта: `resources = produces`; если связана с торговцем — продаёт в рынок сколько влезет, деньги игроку; если продано всё → flip. Железо — продажа в рынок всегда.
  9. Пивоварня: 1 бочка в каналы, 2 в ж/д.
  10. `spentThisRound` растёт на всю потраченную сумму, `hasBuiltOrLinked=true`, уровень снят с `matStack`.
  11. Приоритет слотов с одним значком — найди на странице правил «Строительство» и зафиксируй тестом.
- [ ] **Step 2–4:** FAIL → реализация → PASS.
- [ ] **Step 5: Commit** `feat(engine): build action`.

---

### Task 10: Надстройка

**Files:**
- Modify: `src/actions/build.ts`, `test/build.test.ts`

- [ ] **Step 1: Тесты:** свой жетон той же отрасли, более высокий уровень → ok, старый жетон уходит из игры; другая отрасль → нельзя; чужая угольная шахта, когда уголь есть где-либо на поле **или** на рынке → нельзя; при полном отсутствии → ok; то же для железа; чужой хлопок/мануфактура/керамика/пивоварня → нельзя. Судьба ресурсов на снесённом жетоне — по правилам, тест.
- [ ] **Step 2–4:** FAIL → реализация → PASS.
- [ ] **Step 5: Commit** `feat(engine): overbuilding`.

---

### Task 11: Действие «Сеть»

**Files:**
- Create: `src/actions/network.ts`, `test/network.test.ts`
- Modify: `src/engine.ts`

**Interfaces:**
- Produces: `validateNetwork`, `applyNetwork`.

- [ ] **Step 1: Тесты:** каналы — ровно 1 связь, £3, нужен `link.canal`; ж/д — 1 связь £5 + 1 уголь, 2 связи £15 + 2 угля + 1 пиво (пиво: своя пивоварня где угодно или чужая, связанная со второй связью — сверь); занятая связь → нельзя; не примыкает к сети → нельзя; без сети (`hasBuiltOrLinked=false`) — любая (Review Focus 4); вторая ж/д-связь может примыкать к первой; уголь для каждой ж/д-связи — `validateCoal(state,[a,b],…)` с учётом уже положенной первой связи; `link.rail=false` в ж/д и `link.canal=false` в каналы → нельзя; `spentThisRound` и `hasBuiltOrLinked` обновляются.
- [ ] **Step 2–4:** FAIL → реализация → PASS.
- [ ] **Step 5: Commit** `feat(engine): network action`.

---

### Task 12: «Развивать», «Продать», конец эпохи и игры

**Files:**
- Create: `src/actions/develop.ts`, `src/actions/sell.ts`, `test/develop.test.ts`, `test/sell.test.ts`, `test/era.test.ts`
- Modify: `src/era.ts` (заменить заглушку), `src/engine.ts`, `src/index.ts` (экспорт `score`)

**Interfaces:**
- Produces: `validateDevelop/applyDevelop`, `validateSell/applySell`, `endEra(state): { state; events }`, `score(state): { player: PlayerId; vp: number; income: number; money: number }[]` (отсортировано: ОП, затем уровень дохода, затем деньги — по убыванию).

- [ ] **Step 1: develop:** 1 или 2 отрасли (можно одну дважды), по 1 железу (`validateIron`) за каждую, снимается первый элемент `matStack`; `canDevelop=false` → нельзя; пустой стек → нельзя.
- [ ] **Step 2: sell:** жетон свой, sellable, не перевёрнут; связан с торговцем, чей жетон в `merchantIndex` принимает отрасль; пиво ровно `beerToSell` (свои пивоварни где угодно, чужие — связанные с продаваемым жетоном, бочка торговца — только того, кому продаём, и только если `beer=true`); бочка торговца даёт бонус (money / vp / income / develop бесплатно — `developIndustry`); несколько продаж одним действием; жетон переворачивается → доход; опустевшая пивоварня переворачивается.
- [ ] **Step 3: era:** конец эпохи по пустым рукам и пустой колоде — в ж/д после исчерпания колоды раунды идут без добора, пока руки не опустеют (Review Focus 1); ОП за связь = сумма `linkVp` перевёрнутых жетонов на обоих концах + `linkVp` торговца на конце; ОП перевёрнутых жетонов (жетоны остаются, не переворачиваются обратно); после каналов — снять все связи и жетоны ур. 1, новая перемешанная колода `deckFor(n)`, раздать по 8, вернуть бочки торговцам, `era='rail'`, `round=1`, `actionsLeft=2`; после ж/д — `phase='finished'`, событие `game-end`; ничья — доход, затем деньги. Доход в последнем раунде эпохи — по правилам; тест.
- [ ] **Step 4:** FAIL → реализация → PASS.
- [ ] **Step 5: Commit** `feat(engine): develop, sell, era end and scoring`.

---

### Task 13: legalActions + fuzz-партии

**Files:**
- Create: `src/legal.ts`, `test/fuzz.test.ts`
- Modify: `src/index.ts` (экспорт `legalActions`, `score`, `createGame`, `validate`, `apply`, `viewFor`)

**Interfaces:**
- Produces: `legalActions(state, player): Action[]` — конечный перечень полностью заданных допустимых действий: для каждой карты и каждой цели — одна каноническая раскладка источников (ближайшие по порядку, рынок в конце); develop — варианты с 1 и 2 отраслями; sell — только одиночные продажи (многожетонные продажи UI собирает сам); scout — одна комбинация (первые 3 карты); pass — по каждой карте. Каждое действие обязано проходить `validate`.

- [ ] **Step 1: Тест:**
```ts
import { expect, test } from 'vitest';
import { createGame, apply, validate, legalActions, score } from '../src/index';
import { nextRandom } from '../src/rng';
import { deepFreeze } from './helpers';
test.each([2, 3, 4])('случайная партия до конца, %i игрока', (n) => {
  for (const seed of [1, 2, 3]) {
    let s = createGame(Array.from({ length: n }, (_, i) => `p${i}`), seed);
    let r = { seed: seed * 101 }; let steps = 0;
    while (s.phase === 'playing') {
      const p = s.turnOrder[s.turnIndex]!;
      const acts = legalActions(s, p); expect(acts.length).toBeGreaterThan(0);
      let x: number; [x, r] = nextRandom(r);
      const a = acts[Math.floor(x * acts.length)]!;
      expect(validate(s, p, a)).toEqual({ ok: true });
      s = apply(deepFreeze(s), p, a).state;
      for (const pl of s.players) expect(pl.money).toBeGreaterThanOrEqual(0);
      expect(s.coalMarket).toBeLessThanOrEqual(14); expect(s.ironMarket).toBeLessThanOrEqual(10);
      expect(++steps).toBeLessThan(2000);
    }
    expect(score(s)).toHaveLength(n);
  }
});
```
- [ ] **Step 2–4:** FAIL → реализация → PASS. Любое падение fuzz = баг правил: сведи к юнит-тесту в соответствующем `*.test.ts` и чини там.
- [ ] **Step 5: Commit** `feat(engine): legal action enumeration and full-game fuzz test`.

---

## Контрольная точка

После Task 13 — ревью всей ветки (правила против PDF, данные поля против картинки, покрытие Review Focus). Затем пишется План 2 (сервер + нарезка ассетов + калибратор).
