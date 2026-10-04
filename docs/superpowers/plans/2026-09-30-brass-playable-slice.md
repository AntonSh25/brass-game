# Brass Online — План 2: играбельный срез (сервер + 3D-стол)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2–4 человека открывают ссылку в браузере, садятся за 3D-стол с полем Brass и проходят партию: ходы выбираются из панели допустимых действий, все видят изменения и курсоры друг друга в реальном времени.

**Architecture:** `packages/server` — Node WebSocket-сервер (`ws`) с комнатами в памяти; авторитетно применяет ходы через `@brass/engine` (`validate`/`apply`) и рассылает каждому его `PlayerView`. `packages/client` — Vite + React + React Three Fiber: 3D-стол, фишки на поле по координатам из `board-layout.json`, HTML-панели поверх (рука, игроки, рынки, журнал, панель действий из `legalActions`). Художественная нарезка жетонов/карт — План 3; здесь жетоны процедурные (плашка цвета игрока + подпись).

**Tech Stack:** Node ≥ 20, TypeScript 5, `ws` 8, Vite 5, React 18, three 0.16x, @react-three/fiber 8, @react-three/drei 9, Vitest 2, `concurrently` для `pnpm dev`.

**Spec:** `docs/superpowers/specs/2026-09-28-brass-online-mvp-design.md` (§5 сервер, §6 клиент, §7 калибратор; этапы M3–M5 и базовая часть M6). Движок: `packages/engine` (План 1).

## Global Constraints

- TypeScript strict + `noUncheckedIndexedAccess` во всех пакетах (расширять `tsconfig.base.json`).
- Сервер — единственный источник истины: клиент никогда не меняет состояние сам, только шлёт `action`.
- Клиент никогда не получает `GameState` — только `PlayerView` своего игрока (`viewFor`).
- Все тексты интерфейса и сообщения об ошибках — **на русском**.
- Порты: сервер `2567`, клиент `5173`; Vite проксирует `/ws` на сервер.
- Цвета игроков (фиксированный набор): `red #b5322b`, `blue #2f5d8a`, `green #3f7a3a`, `yellow #c9a227`.
- Команды проверки: `pnpm -r test`, `pnpm -r typecheck` зелёные; для клиента дополнительно `pnpm --filter @brass/client build` без ошибок.
- Движок не менять, кроме экспорта уже существующих функций/данных при необходимости (например, `LOCATIONS`, `LINKS`, `SLOTS`, `tileDef` из `index.ts`).

## Review Focus

1. **Переподключение** — игрок обновил вкладку посреди партии: возвращается на своё место (по токену из localStorage) и видит актуальное состояние. Тест в Task 1.
2. **Чужой ход** — клиент шлёт `action` не в свой ход или невалидный: сервер отвечает `error` с русской причиной, состояние не меняется, соединение не рвётся. Тест в Task 1.
3. **Скрытая информация** — ни одно сообщение сервера не содержит чужую руку или колоду. Тест в Task 1 (проверка JSON всех исходящих сообщений).
4. **Все фишки на поле видимы** — у каждого слота и каждой связи есть координаты в `board-layout.json`. Тест в Task 4 (покрытие всех id из движка).
5. **Панель действий не предлагает невозможного** — всё, что показывает панель, приходит из `legalActions(view)`; при `phase !== 'playing'` или не в свой ход панель пуста. Тест в Task 6.

---

## Файловая структура

```
package.json                       + scripts: dev (concurrently server+client)
packages/server/
  package.json, tsconfig.json
  src/protocol.ts     типы сообщений клиент↔сервер (импортируется клиентом как type-only)
  src/room.ts         Room: лобби, места, старт, применение ходов, presence
  src/rooms.ts        RoomRegistry: создание/поиск комнат по коду
  src/server.ts       ws-сервер: маршрутизация сообщений, heartbeat
  src/main.ts         запуск на порту 2567
  test/room.test.ts   логика комнаты без сети
  test/server.test.ts интеграция с реальными ws-клиентами
packages/client/
  package.json, tsconfig.json, vite.config.ts, index.html
  public/board.webp   поле 2048×2048 (из assets/rendered/board/light.png)
  src/main.tsx, src/App.tsx          роутинг: лобби / стол / калибратор (#calibrate)
  src/net/useConnection.ts           ws-клиент, переподключение, стейт view/events/presence
  src/lobby/Lobby.tsx                создать/войти, имя, цвет, «Начать»
  src/table/Table.tsx                <Canvas>: стол, лампа, камера, поле
  src/table/Board.tsx                поле-текстура + фишки
  src/table/pieces.tsx               TilePiece, LinkPiece, Cube, Barrel
  src/table/Cursors.tsx              курсоры соперников
  src/layout/board-layout.json       координаты слотов/связей/торговцев (UV 0..1)
  src/layout/layout.ts               uvToWorld, slotPos, linkPos
  src/calibrate/Calibrator.tsx       разметка координат кликами
  src/hud/{Hand,Players,Markets,Log,ActionPanel}.tsx
  src/hud/actions.ts                 группировка legalActions → меню
  src/theme.css                      викторианская палитра (минимум)
  test/*.test.ts                     чистые функции (layout, actions)
```

---

### Task 1: Сервер — протокол, комнаты, ходы, переподключение

**Files:**
- Create: `packages/server/{package.json,tsconfig.json}`, `src/{protocol,room,rooms,server,main}.ts`, `test/{room,server}.test.ts`
- Modify: корневой `package.json` (ничего, кроме workspace уже включён)

**Interfaces:**
- Consumes: `@brass/engine` — `createGame`, `validate`, `apply`, `viewFor`, `PlayerView`, `Action`, `GameEvent`, `GameState`.
- Produces (`src/protocol.ts`, ровно эти типы):
```ts
import type { Action, GameEvent, PlayerView } from '@brass/engine';
export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow';
export interface SeatInfo { id: string; name: string; color: PlayerColor; connected: boolean; host: boolean }
export type ClientMsg =
  | { t: 'create'; name: string }                                   // создать комнату и сесть
  | { t: 'join'; room: string; name: string }                       // сесть в комнату (до старта)
  | { t: 'resume'; room: string; token: string }                    // переподключение
  | { t: 'color'; color: PlayerColor }
  | { t: 'start' }                                                  // только хост, 2–4 игрока
  | { t: 'action'; action: Action }
  | { t: 'presence'; pointer: [number, number, number] | null; hover: string | null };
export type ServerMsg =
  | { t: 'joined'; room: string; token: string; me: string }        // токен сохранить в localStorage
  | { t: 'lobby'; room: string; seats: SeatInfo[]; started: boolean }
  | { t: 'view'; view: PlayerView; seats: SeatInfo[] }
  | { t: 'events'; events: GameEvent[] }
  | { t: 'presence'; from: string; pointer: [number, number, number] | null; hover: string | null }
  | { t: 'error'; reason: string };
```
- `Room` (класс, без сети, тестируемый): `constructor(code, seed)`, `addPlayer(name): {id, token}`, `resume(token): id | null`, `setColor(id, color)`, `start(byId)`, `handleAction(id, action): {ok:true, events} | {ok:false, reason}`, `viewFor(id): PlayerView | null`, `seats(): SeatInfo[]`, `setConnected(id, bool)`. `RoomRegistry`: `create(): Room` (код — 5 символов `[A-Z2-9]`, без `O/0/I/1`), `get(code)`.
- `startServer(port): { close(): Promise<void>; port: number }` в `server.ts`.

- [ ] **Step 1: `room.test.ts`** — тесты (каждый отдельный `test`): добавление 2 игроков, цвета уникальны (занятый цвет → ошибка), старт не-хостом → ошибка, старт при 1 игроке → ошибка, после старта `addPlayer` → ошибка «Игра уже началась»; `handleAction` не в свой ход → `{ok:false}` и `viewFor` не изменился; валидный `pass` → `{ok:true}` и ход перешёл; `resume(token)` возвращает того же id; неверный токен → `null`.
- [ ] **Step 2: реализация `room.ts`/`rooms.ts`**. `start` вызывает `createGame(ids, seed)`; id игроков — `p0..p3` в порядке посадки; хост — первый. Сид комнаты — из `crypto.randomInt` в `RoomRegistry.create` (сервер может использовать случайность, движок — нет).
- [ ] **Step 3: `server.test.ts`** — поднять `startServer(0)` (случайный порт), 2 реальных `ws`-клиента: create → join → start → оба получают `view`; игрок 1 шлёт `pass` не в свой ход → `error`; текущий игрок шлёт легальный `pass` → оба получают `events` и новый `view`; **проверка скрытой информации**: в каждом JSON, полученном клиентом A, нет `hand` игрока B с картами (у чужих `hand === null`) и нет ключа `deck`; клиент закрывается и переподключается `resume` → получает `view`; `presence` от A доходит до B (с `from`), но не обратно A.
- [ ] **Step 4: `server.ts`** — `ws` `WebSocketServer({ port, path: '/ws' })`; сообщения — JSON; некорректный JSON/тип → `error`, соединение не закрывать; после каждого успешного хода: всем `events`, затем каждому свой `view`; при подключении/отключении — `lobby` (до старта) или `view` (после); presence рассылать всем, кроме отправителя, троттлить на сервере не нужно (клиент троттлит 20 Гц). Heartbeat ping каждые 15 с; отключение → `setConnected(false)`, место держится (переподключение без таймаута в MVP).
- [ ] **Step 5: `main.ts`** — `startServer(Number(process.env.PORT ?? 2567))`, лог «Сервер Brass слушает :2567». `package.json` scripts: `test` (vitest run), `typecheck`, `dev` (`tsx watch src/main.ts`).
- [ ] **Step 6:** `pnpm -r test && pnpm -r typecheck` → PASS. Commit `feat(server): rooms, authoritative actions, reconnect, presence`.

---

### Task 2: Клиент — каркас, соединение, лобби

**Files:**
- Create: `packages/client/{package.json,tsconfig.json,vite.config.ts,index.html}`, `src/{main.tsx,App.tsx,theme.css}`, `src/net/useConnection.ts`, `src/lobby/Lobby.tsx`, `test/connection.test.ts`
- Modify: корневой `package.json` — `"dev": "concurrently -n server,client \"pnpm --filter @brass/server dev\" \"pnpm --filter @brass/client dev\""`

**Interfaces:**
- Consumes: `ClientMsg`/`ServerMsg`/`SeatInfo`/`PlayerColor` из `@brass/server/src/protocol` (type-only импорт), типы движка.
- Produces: `useConnection(): { status: 'connecting'|'open'|'closed'; room?: string; me?: string; seats: SeatInfo[]; started: boolean; view?: PlayerView; lastEvents: GameEvent[]; log: GameEvent[]; presence: Record<string, {pointer, hover}>; error?: string; send(msg: ClientMsg): void }`. Токен хранится в `localStorage['brass:'+room]`; при загрузке с `?room=CODE` и сохранённым токеном — автоматически `resume`, иначе форма входа.

- [ ] **Step 1:** Vite + React + TS; `vite.config.ts` с `server.proxy['/ws'] = { target: 'ws://localhost:2567', ws: true }`; зависимости: `react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei`, `@brass/engine` (`workspace:*`), dev: `@types/three`, `@vitejs/plugin-react`, `vitest`.
- [ ] **Step 2:** вынести чистый редьюсер `reduce(state, msg: ServerMsg)` из `useConnection` в `src/net/reducer.ts`; тест `test/connection.test.ts`: `joined` сохраняет room/me, `view` обновляет view и seats, `events` дописывает в log (не больше 200 последних), `presence` обновляет запись по `from`, `error` выставляет error.
- [ ] **Step 3:** `Lobby.tsx` — экран «Brass: Бирмингем»: поле «Ваше имя», кнопки «Создать игру» / «Войти по коду»; после входа — ссылка-приглашение (`location.origin + '?room=CODE'`, кнопка «Скопировать»), список мест с цветами, выбор цвета, у хоста кнопка «Начать» (активна при 2–4 игроках). Ошибки — тостом.
- [ ] **Step 4:** `App.tsx`: `#calibrate` → `Calibrator` (заглушка до Task 4); иначе если нет `view` → `Lobby`, иначе → `Table` (заглушка до Task 3).
- [ ] **Step 5:** `pnpm -r test && pnpm -r typecheck && pnpm --filter @brass/client build` → PASS. Ручная проверка: `pnpm dev`, две вкладки, создать → войти по ссылке → начать → обе вкладки переходят к заглушке стола. Commit `feat(client): scaffold, connection, lobby`.

---

### Task 3: 3D-стол — сцена и поле

**Files:**
- Create: `src/table/Table.tsx`, `src/table/Board.tsx`, `public/board.webp`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: мировые координаты: поле — квадрат 10×10 единиц в плоскости XZ, центр (0,0,0), верх поля y=0.02; `uv (0..1, 0..1)` → `x = (u − 0.5)·10`, `z = (v − 0.5)·10` (v растёт вниз по картинке). Эту функцию экспортирует Task 4 (`layout.ts`), здесь — константа `BOARD_SIZE = 10`.

- [ ] **Step 1:** `board.webp` — сконвертировать `assets/rendered/board/light.png` в 2048×2048 WebP (python PIL, качество 85) и положить в `public/`.
- [ ] **Step 2:** `Table.tsx` — `<Canvas shadows camera={{ position: [0, 9, 9], fov: 45 }}>`: стол — плоскость 30×30 тёмного дуба (цвет `#3b2a1a`, `roughness 0.8`, лёгкий процедурный шум не обязателен); поле — `Board`; свет: тёплый `spotLight` над столом (`#ffd9a0`, тени), слабый `ambientLight` (0.25), `hemisphereLight` приглушённый; туман/виньетка не обязательны. `OrbitControls` (drei) с ограничениями: полярный угол 0.2..1.2 рад, дистанция 5..16, без панорамирования за край стола. Клавиша `T` — вид сверху, `R` — вернуть.
- [ ] **Step 3:** `Board.tsx` — плоскость 10×10 с текстурой `board.webp` (`useTexture`, `anisotropy` макс., `colorSpace = SRGBColorSpace`), тонкая рамка-подложка 10.4×10.4 цвета латуни.
- [ ] **Step 4:** проверить `pnpm --filter @brass/client build`; ручная проверка: стол с полем отображается, камера вращается/приближается. Скриншот вручную не требуется. Commit `feat(client): 3D table with board`.

---

### Task 4: Разметка поля — координаты слотов и связей + калибратор

**Files:**
- Create: `src/layout/board-layout.json`, `src/layout/layout.ts`, `src/calibrate/Calibrator.tsx`, `test/layout.test.ts`
- Modify: `packages/engine/src/index.ts` (экспорт `LOCATIONS`, `LINKS`, `MERCHANTS`, `SLOTS`, `tileDef`, если ещё не экспортированы)

**Interfaces:**
- `board-layout.json`: `{ "slots": { [SlotId]: [u, v] }, "links": { [LinkId]: [u, v, angleRad] }, "merchants": { [MerchantId]: [u, v] }, "markets": { "coal": [u,v], "iron": [u,v] } }` — u,v центра клетки слота/середины дорожки связи в долях картинки поля (0..1).
- `layout.ts`: `uvToWorld(u, v): [x, 0.02, z]`, `slotPos(slot): [x,y,z]`, `linkPos(link): { pos: [x,y,z]; angle: number }`, `merchantPos(id)`.

- [ ] **Step 1: тест покрытия** `test/layout.test.ts`: каждый `SlotId` из `SLOTS`, каждый `LinkId` из `LINKS`, каждый торговец из `MERCHANTS` есть в json; все u,v в [0.03, 0.97] (Review Focus 4).
- [ ] **Step 2: первичная разметка моделью.** По `assets/Игровое поле светлая сторона целиком.jpg` (4488 px) определить центры всех клеток слотов (порядок слотов в городе — как в `board.ts`: слева направо, сверху вниз), середины всех связей и угол дорожки в этой точке, позиции торговцев. Работать крупными фрагментами (например, 1500×1500 px с перекрытием), координаты считать в пикселях исходника и делить на 4488. Записать в json. Для контроля — отрисовать точки поверх уменьшенного поля (PIL) в scratchpad и посмотреть глазами; поправить явные промахи.
- [ ] **Step 3: калибратор** `#calibrate`: 2D-страница (не 3D) — картинка поля на весь экран (масштабирование колесом), поверх — точки из json (слоты — квадраты, связи — отрезки по углу, торговцы — круги) с подписями id; перетаскивание мышью меняет координаты; список «не размечено» сбоку; кнопка «Скачать board-layout.json». Для связи — перетаскивание двигает центр, `Shift`+колесо крутит угол.
- [ ] **Step 4:** `pnpm -r test` (тест покрытия зелёный) и build. Commit `feat(client): board layout data and calibrator`.

---

### Task 5: Отрисовка состояния на столе

**Files:**
- Create: `src/table/pieces.tsx`, `src/hud/{Hand,Players,Markets,Log}.tsx`
- Modify: `src/table/Board.tsx`, `src/table/Table.tsx`

**Interfaces:**
- Consumes: `PlayerView` (`tiles`, `links`, `merchants`, `coalMarket`, `ironMarket`, `players`, `turnOrder`, `turnIndex`, `era`, `round`, `deckCount`), `layout.ts`, `tileDef` из движка, `SeatInfo` (имена/цвета).
- Produces: `TilePiece({slot, tile, color})`, `LinkPiece({link, color, era})`, `ResourceStack({kind:'coal'|'iron'|'beer', count, at})`.

- [ ] **Step 1:** `TilePiece` — скруглённая плашка 0.42×0.06×0.42 цвета владельца, сверху надпись (drei `Text`, русский шрифт с кириллицей — подключить woff Google Fonts `PT Serif`) — сокращение отрасли («Хлоп», «Мануф», «Керам», «Уголь», «Железо», «Пиво») и римский уровень; перевёрнутый жетон — тёмная сторона + золотая окантовка; на жетоне — кубики/бочки по `resources` (уголь — чёрные кубики 0.07, железо — оранжевые, пиво — маленькие коричневые цилиндры).
- [ ] **Step 2:** `LinkPiece` — плашка 0.55×0.05×0.16 цвета владельца, повёрнута на угол связи; эпоха каналов — с синей полосой, ж/д — с тёмной «шпальной» полосой.
- [ ] **Step 3:** HUD (HTML поверх Canvas, `theme.css`: пергамент `#efe3c8`, латунь `#b08d57`, тёмно-зелёный `#1f3b2d`, бордо `#6b1f24`, шрифт `PT Serif`): `Players` — карточки игроков (имя, цвет, £, доход (уровень), ОП, карт в руке, отметка текущего хода и «не в сети»); `Markets` — рынки угля/железа (кубы и текущая цена покупки), эпоха/раунд, колода; `Hand` — карты руки внизу веером (название города/отрасли по-русски, джокеры отдельно); `Log` — последние 30 записей журнала (`action.text`, конец раунда, конец эпохи).
- [ ] **Step 4:** визуальная проверка фишек — в Task 6 (до панели действий ходов не сделать). Здесь: build + typecheck, HUD виден после старта партии. Commit `feat(client): render board state and HUD`.

---

### Task 6: Панель действий — ходы из legalActions

**Files:**
- Create: `src/hud/actions.ts`, `src/hud/ActionPanel.tsx`, `test/actions.test.ts`
- Modify: `src/table/Board.tsx` (подсветка цели), `src/App.tsx`

**Interfaces:**
- Consumes: `legalActions(view as unknown as GameState, me)` (движок читает только поля, присутствующие во view — гарантия Плана 1).
- Produces: `groupActions(actions: Action[]): ActionMenu` где `ActionMenu = { type: Action['type']; label: string; options: { key: string; label: string; target?: { slot?: SlotId; links?: LinkId[] }; action: Action }[] }[]`; `describeAction(action, view): string` — русское описание («Построить Угольную шахту II в Дадли за £7», «Проложить ж/д Бирмингем—Ковентри», «Продать Хлопок в Уоррингтон (+пиво у торговца)»).

- [ ] **Step 1: тесты `actions.test.ts`:** на состоянии `createGame` (через движок, в тесте допустимо) — `groupActions(legalActions(...))` содержит группу `pass` и `loan`; для не-текущего игрока `legalActions` пуст → меню пустое (Review Focus 5); `describeAction` для build/network/sell/develop/loan/scout/pass даёт непустые русские строки без латинских id отраслей.
- [ ] **Step 2:** `ActionPanel` — справа: вкладки типов действий («Строить», «Сеть», «Развивать», «Продать», «Заём», «Разведка», «Пас») с количеством вариантов; внутри — список вариантов (с поиском по тексту); наведение на вариант подсвечивает цель на поле (слот — светящаяся рамка, связи — светящиеся плашки-призраки цвета игрока); клик → подтверждение «Сделать ход?» → `send({t:'action', action})`. Не свой ход — панель показывает «Ходит <имя>…». Ошибка сервера — тост.
- [ ] **Step 3:** ручная проверка: `pnpm dev`, 2 вкладки, сыграть ≥ 10 ходов разных типов, убедиться что фишки/связи/кубы появляются у обоих, журнал обновляется. Commit `feat(client): action panel from legalActions`.

---

### Task 7: Присутствие — курсоры соперников и наведение

**Files:**
- Create: `src/table/Cursors.tsx`
- Modify: `src/table/Table.tsx`, `src/net/useConnection.ts`

- [ ] **Step 1:** на `pointermove` по полю/столу — точка пересечения луча с плоскостью y=0 → `send({t:'presence', pointer, hover})` не чаще 20 раз/с (троттлинг в клиенте); `hover` — id слота/связи под курсором, если есть. При уходе курсора с Canvas — `pointer: null`.
- [ ] **Step 2:** `Cursors` — для каждого другого игрока: светящаяся капля/«перо» цвета игрока над точкой (y=0.3), плавная интерполяция позиции (lerp 0.25 за кадр), подпись имени (drei `Html` или `Text`); `hover` соперника — тонкая рамка его цвета вокруг слота/связи.
- [ ] **Step 3:** тест на троттлинг — чистая функция `throttle(fn, ms)` в `src/net/throttle.ts` с fake timers. Ручная проверка в 2 вкладках. Commit `feat(client): opponents' cursors and hover presence`.

---

### Task 8: Запуск и документация

**Files:**
- Create: `README.md`
- Modify: корневой `package.json`

- [ ] **Step 1:** `README.md` (по-русски): требования (Node 20, pnpm 9), `pnpm install`, `pnpm dev`, открыть `http://localhost:5173`, как пригласить друга в локальной сети (`pnpm dev -- --host`, открыть по IP), калибратор `#calibrate` (как поправить координаты и куда положить скачанный json), `pnpm test`.
- [ ] **Step 2:** полный прогон `pnpm -r test && pnpm -r typecheck && pnpm --filter @brass/client build`. Commit `docs: how to run locally`.

---

## Контрольная точка
После Task 8 — финальное ревью ветки и плейтест пользователем в двух вкладках/на двух устройствах. План 3: арт (нарезка жетонов и карт), выбор хода кликом по полю, анимации событий, викторианский HUD, звук.
