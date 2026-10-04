# Финал MVP — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** играбельная от начала до подсчёта очков и красивая партия: оригинальный арт, анимации, викторианский HUD, итоговый экран, русский журнал, автотест полной партии через сервер.

**Architecture:** офлайн-нарезка арта Python-скриптом в `packages/client/public/art` (коммитится); клиент получает чистый модуль путей `src/art/art.ts` и текстуры на плашках; анимации — маленькие хуки поверх `useFrame` + чистые функции easing; HUD — CSS и новый оверлей итога; сервер — интеграционный тест полной партии ботами.

**Tech Stack:** Python 3 + Pillow (уже в `.venv`), TypeScript, React 18, R3F/drei, Vitest, ws.

**Spec:** `docs/superpowers/specs/2026-10-04-mvp-finish-design.md`

**Режим исполнения:** inline, без ревью плана (просьба пользователя). Шаги задают интерфейсы и тест-кейсы; код пишется сразу в репозиторий.

## Global Constraints

- Тексты интерфейса и журнала — по-русски, без сырых латинских id.
- `PlayerColor` = `'red' | 'blue' | 'purple' | 'yellow'`.
- Арт: жетон 256×256, карта 300×420, WebP q85; пути `public/art/tiles/<color>/<industry>-<level>-{front,back}.webp`, `public/art/links/<color>-{canal,rail}.webp`, `public/art/cards/<key>.webp`, `public/art/cards/back.webp`.
- Анимации без аллокаций в кадре; не проигрываются для первого `view` после входа.
- Звук — вне рамок.
- Перед каждым коммитом: `pnpm test && pnpm typecheck`; в конце — `pnpm build`.

## Review Focus

1. Переподключение/вход в идущую партию → стол появляется сразу, без анимации всех жетонов. — тест `shouldAnimate` в Task 5.
2. Жетон, у которого нет файла арта (опечатка в манифесте) → ошибка ловится тестом, а не чёрной плашкой в игре. — `art.test.ts` в Task 4.
3. 4 игрока до конца партии через сервер без `error`. — `fullgame.test.ts` в Task 8.
4. Итог партии при равенстве ОП → порядок как в `rankPlayers` (доход, затем деньги). — тест в Task 7.
5. Старое значение цвета `green` в сохранённой сессии/запросе → сервер отвечает ошибкой валидации, а не падает. — тест в Task 2.

---

### Task 1: Движок — русские тексты событий

**Files:** Modify `packages/engine/src/actions/develop.ts`, `sell.ts`; Test `packages/engine/test/event-text.test.ts`.
- [ ] Тест: `apply` развития хлопка → текст содержит «хлопк», не содержит `/\b(cotton|manufacturer|pottery|coal|iron|brewery)\b/`; продажа → текст содержит название торговца по-русски и отрасль. FAIL → реализация (`INDUSTRY_NAME`/`INDUSTRY_NAMES`, `MERCHANTS[].name`, `LOCATIONS[].name`) → PASS → commit `fix(engine): russian event texts for develop and sell`.

### Task 2: Цвета игроков под арт

**Files:** Modify `packages/server/src/protocol.ts`, `room.ts`, `server.ts`, `packages/client/src/theme/colors.ts`, тесты `server/test/room.test.ts`, `server/test/server.test.ts`, `client/test/connection.test.ts`.
**Produces:** `PlayerColor = 'red' | 'blue' | 'purple' | 'yellow'`; `PLAYER_COLOR_HEX` = red `#a8452c`, blue `#6f8299`, purple `#7d5a9c`, yellow `#b8912f`; подписи «Терракотовый», «Стальной», «Фиолетовый», «Золотой».
- [ ] Тест сервера: `{t:'color', color:'green'}` → `error`, соединение живо (Review Focus 5); `purple` принимается. FAIL → замена id → PASS → commit `feat: player colors match tile art`.

### Task 3: Нарезка арта

**Files:** Create `tools/slice-assets/slice.py`, `tools/slice-assets/manifest.json`; output `packages/client/public/art/**`.
**Produces:** файлы по путям из Global Constraints. Ключи карт: `loc-<locationId>`, `ind-<industries через +>` (например `ind-cotton+manufacturer`), `wild-location`, `wild-industry`, `back`.
- [ ] Определить сетку жетонов автоматически: ячейки — непрерывные области не-белого цвета (порог), отсортированы по рядам; метки рядов p1 (лицо) по картинке страницы; обороты — зеркально по колонкам; проверить на contact sheet.
- [ ] Карты: сетка 3×3 по линиям реза; метки каждой ячейки стр. 1–8, 11 вручную по картинкам.
- [ ] Запуск, сводка, contact sheet глазами; commit `feat(art): slice tile, link and card art`.

### Task 4: Клиент — арт на столе и в руке

**Files:** Create `packages/client/src/art/art.ts`; Modify `table/pieces.tsx`, `hud/Hand.tsx`, `hud/Markets.tsx`, `theme.css`; Test `client/test/art.test.ts`.
**Produces:** `tileArt(color, industry, level, side: 'front'|'back'): string`, `linkArt(color, era): string`, `cardArt(card: Card): string`, `CARD_BACK: string`.
- [ ] Тест: для всех цветов × `TILES` движка × сторон — файл существует в `public/art` (Review Focus 2); для каждой карты `createGame(4 игрока)` (колода + руки + джокеры) — файл существует; связи 4×2. FAIL → реализация → PASS.
- [ ] `TilePiece`: верхняя грань — `useTexture(tileArt(...))`, борта — цвет владельца; `LinkPiece` — текстура связи. `Hand` — `<img>` карты. `Markets` — рубашка с числом.
- [ ] typecheck, commit `feat(client): original art on tiles, links and cards`.

### Task 5: Анимации

**Files:** Create `client/src/anim/ease.ts`, `client/src/anim/useAppear.ts`; Modify `table/pieces.tsx`, `hud/Players.tsx`; Test `client/test/ease.test.ts`.
**Produces:** `easeOutCubic(t)`, `tween(from, to, t)`, `progress(start, now, duration)` (0..1, зажато), `shouldAnimate(firstViewSeen: boolean)`; хук `useAppear(enabled, durationMs, apply: (k: number) => void)`; хук `useTicker(value, durationMs): number`.
- [ ] Тесты: `easeOutCubic(0)=0`, `(1)=1`, монотонность; `progress` зажат; `tween`; `shouldAnimate(false)=false` (Review Focus 1). FAIL → PASS.
- [ ] Жетон — опускание 0.6→0 за 350 мс; переворот — поворот 400 мс; связь — масштаб 300 мс; деньги/ОП в `Players` — тикер 500 мс. Включение анимации — контекст `AnimationGate` (true после первого отрисованного `view`).
- [ ] commit `feat(client): appear/flip animations and ticking counters`.

### Task 6: Викторианский HUD

**Files:** Modify `theme.css`, `index.html`, `App.tsx`, `hud/ActionBar.tsx`, `hud/ActionPanel.tsx`.
- [ ] Playfair Display (Google Fonts, fallback PT Serif) для заголовков; пергамент + SVG-шум; двойная латунная рамка с уголками; заголовки-ленты.
- [ ] `ActionBar` переносится в правую панель «Действия» (подсказка + кнопки столбиком), центр-низ освобождается.
- [ ] typecheck/build, commit `feat(client): victorian HUD, action bar in side panel`.

### Task 7: Итог партии и конец эпохи

**Files:** Create `client/src/hud/finalScore.ts`, `hud/GameOver.tsx`, `hud/EraToast.tsx`; Modify `App.tsx`; Test `client/test/finalScore.test.ts`.
**Produces:** `finalRows(view): {place, playerId, vp, canalVp, railVp, income, money}[]`; `lastEraEnd(log): {era, vp} | null`.
- [ ] Тесты: места по `rankPlayers`, равенство ОП — по доходу, затем деньгам (Review Focus 4); `canalVp`/`railVp` из событий `era-end`; без `era-end` — 0. FAIL → PASS.
- [ ] `GameOver` — оверлей при `phase==='finished'`, кнопка «Вернуться в лобби» (сброс сессии вкладки как при выходе); `EraToast` — на новое `era-end` в журнале.
- [ ] commit `feat(client): final scoring screen and era-end toast`.

### Task 8: Полная партия через сервер

**Files:** Create `packages/server/test/fullgame.test.ts`.
- [ ] Боты на `ws`: create/join/start; в свой ход — случайный ход из `legalActions(view)` (сид); до `game-end`; у всех `phase:'finished'`; ноль `error`; 2 и 4 игрока (Review Focus 3). Если падает — systematic-debugging, фикс с тестом.
- [ ] commit `test(server): full game played by bots through the server`.

### Task 9: Финал

- [ ] README: раздел про арт (`tools/slice-assets`), обновить список цветов; полный прогон `pnpm test && pnpm typecheck && pnpm build`; ручная проверка в браузере (старт, ход, арт, анимация чужого хода, итог через состояние близкое к концу — достаточно автотеста + визуальной проверки оверлея).
- [ ] commit `docs: MVP finish notes`.
