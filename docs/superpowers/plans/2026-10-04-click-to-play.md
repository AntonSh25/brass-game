# Ход кликом — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ход «карта → цель на поле → уточнение → подтверждение» вместо панели-списка, с полным набором выборов по правилам (сбрасываемая карта, источники, несколько продаж).

**Architecture:** движок получает функции перечисления выборов (`ironOptions`, `legalSales`, экспорт `coalOptions`/`beerOptions`). Клиент — чистая логика в `src/turn/` (цели, альтернативы источников, редьюсер сборщика хода) + тонкие React-компоненты (`Hand`, `ActionBar`, `MovePopup`, `DevelopDialog`, `SellTray`), подсветка набора целей на `Board`, клик по полю в `Table`. Сервер не меняется.

**Tech Stack:** TypeScript, Vitest, React 18, React Three Fiber/drei, pnpm workspaces.

**Spec:** `docs/superpowers/specs/2026-10-04-click-to-play-design.md`

**Режим исполнения:** пользователь разрешил реализацию без ревью плана; исполняется inline в той же сессии. Поэтому шаги задают интерфейсы и тест-кейсы, а код пишется сразу в репозиторий (без дублирования в план).

## Global Constraints

- Все тексты интерфейса — на русском, без сырых латинских id (как в плане 2).
- Движок детерминирован и не читает скрытую информацию: новые функции читают только поля `PlayerView`.
- Сервер — единственный арбитр; клиент проверяет черновик `validate(view as unknown as GameState, view.me, action)` лишь для UX.
- Без аллокаций на кадр в `useFrame` (как в плане 2).
- Проверка ветки: `pnpm test && pnpm typecheck && pnpm build` — всё зелёное перед каждым коммитом.

## Review Focus

1. Смена хода/нового `view`, пока игрок в середине сборки хода (карта ушла из руки, чужой ход) → сборщик сбрасывается, без исключений. — тест в Task 4 (`syncWithView`).
2. Клик-перетаскивание камеры, закончившийся над слотом → не считается кликом. — тест `isClickNotDrag` в Task 5.
3. Двойная ж/д: вторая связь недоступна (нет пива/денег) → после первой сразу подтверждение одиночной, без «пустого» шага. — тест в Task 4.
4. Продажа: после первой продажи второй жетон, требовавший то же пиво, больше не подсвечен. — тест `legalSales` в Task 1.
5. Разведка при < 3 картах / с джокером в руке → кнопка неактивна с причиной. — тест `actionAvailability` в Task 2.

---

### Task 1: Движок — функции выборов

**Files:**
- Modify: `packages/engine/src/legal.ts` (вынести перечисление продаж; добавить `legalSales`, `ironOptions`)
- Modify: `packages/engine/src/actions/sell.ts` (экспорт `processSales`)
- Modify: `packages/engine/src/index.ts` (экспорт `coalOptions`, `beerOptions`, `ironOptions`, `legalSales`)
- Test: `packages/engine/test/choices.test.ts`

**Interfaces — Produces:**
- `ironOptions(state: GameState): IronSource[]` — `{kind:'tile', slot}` для жетонов железа с `resources > 0` (по `slot` отсортировано), затем `{kind:'market'}`.
- `legalSales(state: GameState, player: PlayerId, prior: Sale[]): Sale[]` — `[]` если не ход игрока / пустая рука / `prior` невалиден; иначе продажи на состоянии после `processSales(state, player, prior)`, по одной канонической раскладке пива на пару (жетон, торговец-слот), без жетонов из `prior`; каждая проходит `validate(state, player, {type:'sell', card: hand[0].id, sales:[...prior, sale]})`.
- `coalOptions(state, at: NodeId[])`, `beerOptions(state, player, at: NodeId[])` — без изменений, только экспорт.

- [ ] **Step 1: тесты** `choices.test.ts`:
  - `ironOptions` на старте — только `[{kind:'market'}]`; после постановки жетона железа с кубами (через helpers-модификацию состояния) — его слот первым, рынок последним.
  - `legalSales(state, p, [])` на старте — `[]` (нечего продавать).
  - сценарий: у игрока два продаваемых жетона, связанных с торговцем, пива ровно на одну продажу → `legalSales(..., [])` содержит оба; после выбора первого `legalSales(..., [first])` не содержит второй.
  - все элементы `legalSales` проходят `validate` полного `sell`.
  - `legalSales` с `prior`, ссылающимся на чужой жетон → `[]`.
- [ ] **Step 2:** прогнать — FAIL (нет экспорта).
- [ ] **Step 3:** реализация: `saleCandidates(state, player, p): Sale[]` из тела `sellCandidates`; `sellCandidates` = `saleCandidates(...).map(s => ({type:'sell', card, sales:[s]}))`; `legalSales` поверх `processSales`.
- [ ] **Step 4:** `pnpm --filter @brass/engine test` — PASS (в т.ч. fuzz).
- [ ] **Step 5:** commit `feat(engine): choice helpers — ironOptions, legalSales, exported coal/beer options`.

### Task 2: Клиент — цели по карте (`src/turn/targets.ts`)

**Files:** Create `packages/client/src/turn/targets.ts`; Test `packages/client/test/targets.test.ts`.

**Interfaces — Consumes:** `legalActions`, `validate`, `legalSales` (Task 1).
**Produces:**
- `type Mode = 'build' | 'network' | 'develop' | 'sell' | 'loan' | 'pass' | 'scout'`
- `asState(view: PlayerView): GameState` — приведение (один источник этой оговорки).
- `isValid(view, action): ValidationResult`
- `withCard(action: Action, card: CardId): Action` — для всех типов, кроме `scout` (возвращает как есть).
- `buildTargets(actions: Action[], card: CardId): Map<SlotId, BuildAction[]>`
- `networkFirstLinks(view, actions, card): Map<LinkId, NetworkAction>` — одиночные ходы `network` с подменённой картой, прошедшие `isValid`.
- `networkSecondLinks(view, actions, card, first: LinkId): Map<LinkId, NetworkAction>` — двойные ходы с `links[0] === first` (или `links[1] === first` — тогда переставить не нужно: ключ — другая связь), с подменённой картой, прошедшие `isValid`.
- `developChoices(view, actions, card): DevelopAction[]` — с подменённой картой, прошедшие `isValid`.
- `sellTargets(view, card, sales: Sale[]): Map<SlotId, Sale[]>` — `legalSales(asState(view), view.me, sales)` по слоту.
- `actionAvailability(view, actions, card): Record<Mode, {enabled: boolean; reason?: string}>` — `build`: есть цели; `network`/`develop`/`loan`/`pass`: есть вариант с подменённой картой (`reason` — из `isValid` первого кандидата или «Нет доступных вариантов»); `sell`: `sellTargets` не пуст; `scout`: в руке ≥ 3 карты и `isValid` разведки с этой картой + двумя любыми другими.

- [ ] **Step 1: тесты:** на `createGame` (2 игрока, seed 1) для текущего игрока: у каждой карты руки `buildTargets` — подмножество `build`-ходов этой карты; для карты-локации все слоты — в этой локации или (если сеть пуста) любые; `networkFirstLinks` с картой ≠ `hand[0]` непуст и каждый проходит `validate`; `developChoices` с последней картой руки — все `validate`; `actionAvailability(...).pass.enabled === true`; `scout` недоступен, если в руке джокер (подменить руку в состоянии через spread) — `reason` непустая русская строка; вне своего хода (`actions = []`) все режимы `enabled: false`.
- [ ] **Step 2:** FAIL → **Step 3:** реализация → **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(client): card-driven move targets`.

### Task 3: Клиент — альтернативы ресурсов (`src/turn/sources.ts`)

**Files:** Create `packages/client/src/turn/sources.ts`; Test `packages/client/test/sources.test.ts`.

**Interfaces — Produces:**
- `interface Choice { key: string; label: string; current: string; alternatives: { label: string; action: Action }[] }`
- `draftChoices(view: PlayerView, draft: Action): Choice[]` — по одной `Choice` на каждую позицию: `build.coal[i]`, `build.iron[i]`, `network.coal[i]`, `network.beer[i]`, `develop.iron[i]`, `sell.sales[j].beer[i]`, `sell.sales[j].developIndustry`, `sell.sales[j]` (торговец). Альтернатива = черновик с заменённой одной позицией, прошедший `isValid` и отличающийся от текущего. `Choice` включается, только если `alternatives.length > 0`.
- `sourceLabel(view, src: CoalSource | IronSource | BeerSource): string` — «шахта «<локация>»», «рынок», «пивоварня «<локация>» (<владелец: своя/чужая>)», «бочка торговца «<имя>»».

- [ ] **Step 1: тесты:** черновик `build` без ресурсов → `[]`; черновик с углём при двух равноудалённых шахтах (состояние, собранное вручную: две шахты с кубами в соседних локациях, связи построены) → одна `Choice` с альтернативой другой шахты, и она проходит `validate`; черновик с рынком железа при наличии жетона железа → альтернатива «железо с жетона»; подписи без латинских id.
- [ ] **Step 2:** FAIL → **Step 3:** реализация → **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(client): resource source alternatives for move drafts`.

### Task 4: Клиент — сборщик хода (`src/turn/moveBuilder.ts`)

**Files:** Create `packages/client/src/turn/moveBuilder.ts`; Test `packages/client/test/moveBuilder.test.ts`.

**Interfaces — Consumes:** Task 2. **Produces:**
```ts
type BuilderState =
  | { step: 'idle' }
  | { step: 'card'; card: CardId; mode: 'build' | 'network' }
  | { step: 'network-second'; card: CardId; first: NetworkAction; seconds: LinkId[] }
  | { step: 'develop'; card: CardId; selected: Industry[] }
  | { step: 'sell'; card: CardId; sales: Sale[] }
  | { step: 'scout'; cards: CardId[] }
  | { step: 'confirm'; options: Action[]; draft: Action; back: BuilderState; error?: string };
type BuilderEvent =
  | { t: 'selectCard'; card: CardId } | { t: 'mode'; mode: Mode }
  | { t: 'clickSlot'; slot: SlotId } | { t: 'clickLink'; link: LinkId }
  | { t: 'toggleIndustry'; industry: Industry } | { t: 'pickOption'; index: number }
  | { t: 'replaceDraft'; action: Action } | { t: 'done' } | { t: 'back' } | { t: 'reset' };
interface BuilderCtx { view: PlayerView; actions: Action[] }
function reduceBuilder(s: BuilderState, e: BuilderEvent, ctx: BuilderCtx): BuilderState;
function syncWithView(s: BuilderState, ctx: BuilderCtx): BuilderState; // idle, если карта(ы) не в руке или actions пуст
function boardTargets(s: BuilderState, ctx: BuilderCtx): { slots: SlotId[]; links: LinkId[]; selectedSlots: SlotId[]; selectedLinks: LinkId[] };
```
Правила переходов: см. спеку §2. `confirm` строится функцией `toConfirm(options, back, ctx)`: `draft = options[0]`, `error` = причина `isValid`, если не прошёл.

- [ ] **Step 1: тесты:** `selectCard` из idle → `card/build`; повторный `selectCard` той же карты → idle; другой карты → `card` с новой картой; `clickSlot` по цели → `confirm` с `options` = варианты слота; по не-цели → без изменений; `mode:'pass'` → `confirm` с `pass` выбранной картой; `mode:'loan'` аналогично; `mode:'scout'` → `scout` с `[card]`, ещё два `selectCard` → 3 карты, `done` → `confirm` со `scout`; `done` при 2 картах → без изменений; `mode:'develop'` → `toggleIndustry` ×2 → `done` → `confirm` с двумя отраслями; третья отрасль не добавляется; `back` из `confirm` возвращает `back`; `back` из `card` → idle; канал (эпоха каналов) `clickLink` → сразу `confirm` (вторых нет) — Review Focus 3; `syncWithView` при пустом `actions` → idle; при карте не из руки → idle — Review Focus 1; `boardTargets` в `card/build` = ключи `buildTargets`.
- [ ] **Step 2:** FAIL → **Step 3:** реализация → **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(client): move builder state machine`.

### Task 5: Поле — подсветка набора целей и клик

**Files:** Modify `packages/client/src/table/Board.tsx`, `packages/client/src/table/Table.tsx`; Create `packages/client/src/table/pick.ts`; Test `packages/client/test/pick.test.ts`.

**Interfaces — Produces:**
- `Board` prop `targets?: BoardTargets | null` (`BoardTargets` = результат `boardTargets`) вместо `highlight`. Цели — `HighlightSlot`/`HighlightLink` (приглушённо), выбранные — ярче (`selected` prop → больше `emissiveIntensity`).
- `Table` props `targets`, `onPick?: (id: string) => void`, `popup?: ReactNode` (рендерится внутри `Canvas`).
- `pick.ts`: `isClickNotDrag(down: {x,y}, up: {x,y}, threshold = 5): boolean`; `pickTarget(point, targets): string | null` — ближайший к точке id из `targets.slots ∪ targets.links` в радиусе `hoverTarget` (0.3), иначе `null`.

- [ ] **Step 1: тесты** `pick.test.ts`: `isClickNotDrag` 0/4/6 px; `pickTarget` выбирает только среди целей (слот рядом, но не цель → `null`), слот предпочтительнее связи на равном расстоянии.
- [ ] **Step 2:** FAIL → **Step 3:** реализация + подключение в `Table` (`onPointerDown` запоминает экранную точку, `onClick` проверяет `isClickNotDrag`, затем `pickTarget`) — Review Focus 2.
- [ ] **Step 4:** PASS, `pnpm --filter @brass/client typecheck`.
- [ ] **Step 5:** commit `feat(client): board target highlights and click picking`.

### Task 6: HUD — рука, панель действий, всплывающие окна, сборка в `App`

**Files:** Modify `hud/Hand.tsx`, `hud/ActionPanel.tsx`, `hud/actions.ts`, `App.tsx`, `theme.css`; Create `hud/ActionBar.tsx`, `table/MovePopup.tsx`, `hud/DevelopDialog.tsx`, `hud/SellTray.tsx`, `turn/useMoveBuilder.ts`; Test: обновить `test/actions.test.ts`.

**Interfaces:**
- `useMoveBuilder(view, send, connected)` → `{ state, dispatch, targets, availability, submit }`; внутри `useMemo(legalActions)`, `useEffect` → `syncWithView` при новом `view`; `submit()` шлёт `{t:'action', action: draft}` и делает `reset`; глобальный Esc → `back`.
- `Hand` props: `selected: CardId[]`, `onSelect?: (card) => void` (undefined — не свой ход).
- `ActionBar` props: `availability`, `active: Mode | null`, `onMode`, `onDone?`, `doneLabel?`.
- `MovePopup` (внутри Canvas, drei `Html` у позиции цели; для целей без позиции — `DevelopDialog`/центр экрана): заголовок `describeAction(draft)`, переключатель `options` (если > 1, подписи — отрасль/уровень), `draftChoices` со ссылкой «изменить» → выпадающий список альтернатив → `replaceDraft`, ошибка, кнопки «Сделать ход» (disabled при `!connected` или `error`) / «Отмена».
- `ActionPanel`: удалить список/вкладки, оставить «Ходит <имя>…» / «Ваш ход: выберите карту» / итог / тост. Из `actions.ts` удалить `groupActions`, `ActionOption`, `ActionGroup`, `ActionMenu`, `ActionTarget`, `actionKey`, `actionTarget`, `TYPE_LABEL`, `ACTION_TYPE_ORDER` (если не используются) и их тесты; `describeAction` остаётся.
- `App`: `highlight` state заменяется на builder; `Table` получает `targets`, `onPick` (→ `clickSlot`/`clickLink` по `isSlotId`), `popup`.

- [ ] **Step 1:** обновить `actions.test.ts` (убрать тесты `groupActions`, оставить `describeAction`/`rankPlayers`/`actionPanelTitle`).
- [ ] **Step 2:** реализация компонентов и проводки.
- [ ] **Step 3:** `pnpm test && pnpm typecheck && pnpm build` — PASS.
- [ ] **Step 4:** ручная проверка в браузере (`pnpm dev`, две вкладки): строительство, канал, развитие 1/2, продажа (если доступна), заём, пас, разведка; ошибки консоли отсутствуют.
- [ ] **Step 5:** commit `feat(client): click-to-play — hand, action bar, move popup`.

### Task 7: Финал

- [ ] **Step 1:** README: раздел «Как ходить» (карта → цель → подтверждение, Esc — назад).
- [ ] **Step 2:** полный прогон `pnpm test && pnpm typecheck && pnpm build`; отметить галочки в этом плане.
- [ ] **Step 3:** commit `docs: how to play (click-to-play)`.
