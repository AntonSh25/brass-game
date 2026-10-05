# Компоненты на столе — план

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Исполнение inline без ревью плана (просьба пользователя).

**Goal:** маркеры ОП/дохода на шкале, портреты порядка хода, стопки карт, лотки жетонов. **Spec:** `docs/superpowers/specs/2026-10-05-table-components-design.md`

## Global Constraints
- Только клиент (+ нарезка портретов); сервер и движок не меняются.
- Без аллокаций в кадре; позиции — из чистых модулей с тестами.

## Review Focus
1. ОП > 99 — маркер на втором круге, а не за полем (тест `trackPos(100)`).
2. Два игрока с одинаковыми ОП/доходом — маркеры не сливаются (тест `stackOffset`).
3. Пустая колода/стопка джокеров — ничего не рисуется (проверка в компоненте, n=0).
4. 2/3/4 игрока — лотков столько же, свой у ближнего края (тест `trayLayout`).

### Task 1: Шкала прогресса — `src/layout/track.ts` + тест; маркеры ОП/дохода (`TrackMarkers`).
### Task 2: Портреты — нарезка (`tools/slice-assets`, `art/portraits/<color>.webp`), `portraitArt`, тест; `TurnOrder` на бочках.
### Task 3: Стопки карт — `tableSpots.ts`, `CardPiles` (колода, джокеры).
### Task 4: Лотки жетонов — `trayLayout` + тест, `TileTrays`.
### Task 5: Проверка в браузере (партия ботов на 4), README, коммит.
