import { boardLayout, linkPos, slotPos } from '../layout/layout';

/** Точка в мировых координатах сцены (та же форма, что и `pointer` в протоколе `presence`). */
export type Vec3 = readonly [number, number, number];

/**
 * Максимальное расстояние (мировые единицы) от курсора до центра слота/связи,
 * при котором он ещё считается наведённым (см. task-7-brief.md, Step 1).
 */
const HOVER_RADIUS = 0.3;

function dist(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Чистая функция: по мировой точке курсора на плоскости стола ищет ближайший
 * слот (в пределах `HOVER_RADIUS`), а если слота рядом нет — ближайшую
 * связь. Возвращает `SlotId`/`LinkId` (обе — просто `string`, см.
 * `@brass/engine`) или `null`, если рядом ничего нет. Не зависит от three.js
 * и React — используется и в `Table.tsx` (что слать в `presence`), и в
 * `Cursors.tsx` (что подсвечивать под курсором соперника).
 */
export function hoverTarget(point: Vec3): string | null {
  let bestSlot: string | null = null;
  let bestSlotDist = Infinity;
  for (const slotId of Object.keys(boardLayout.slots)) {
    const d = dist(point, slotPos(slotId));
    if (d < bestSlotDist) {
      bestSlotDist = d;
      bestSlot = slotId;
    }
  }
  if (bestSlot !== null && bestSlotDist <= HOVER_RADIUS) {
    return bestSlot;
  }

  let bestLink: string | null = null;
  let bestLinkDist = Infinity;
  for (const linkId of Object.keys(boardLayout.links)) {
    const d = dist(point, linkPos(linkId).pos);
    if (d < bestLinkDist) {
      bestLinkDist = d;
      bestLink = linkId;
    }
  }
  if (bestLink !== null && bestLinkDist <= HOVER_RADIUS) {
    return bestLink;
  }

  return null;
}

/** `true`, если `id` — это `SlotId` из разметки поля (для выбора визуала подсветки в `Cursors.tsx`). */
export function isSlotId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(boardLayout.slots, id);
}

/** `true`, если `id` — это `LinkId` из разметки поля. */
export function isLinkId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(boardLayout.links, id);
}
