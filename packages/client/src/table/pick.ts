import { linkPos, slotPos } from '../layout/layout';
import type { BoardTargets } from '../turn/moveBuilder';
import type { Vec3 } from './hover';

/** Максимальный сдвиг указателя (px) между нажатием и отпусканием, при котором это ещё клик, а не поворот камеры. */
const CLICK_THRESHOLD_PX = 5;

/** Радиус попадания по цели (мировые единицы) — тот же, что у наведения (`hover.ts`). */
const PICK_RADIUS = 0.3;

export function isClickNotDrag(
  down: { x: number; y: number },
  up: { x: number; y: number },
  threshold = CLICK_THRESHOLD_PX,
): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= threshold;
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Ближайшая к точке клика цель хода (слот или связь из `targets`) в пределах
 * `PICK_RADIUS`; `null`, если рядом целей нет. В отличие от `hoverTarget`,
 * выбирает только среди подсвеченных целей — клик чуть мимо маленького слота
 * не «перехватывается» соседним слотом, который сейчас не цель.
 */
export function pickTarget(point: Vec3, targets: Pick<BoardTargets, 'slots' | 'links'>): string | null {
  let best: string | null = null;
  let bestDist = PICK_RADIUS;
  for (const slot of targets.slots) {
    const d = dist(point, slotPos(slot));
    if (d <= bestDist) {
      best = slot;
      bestDist = d;
    }
  }
  for (const link of targets.links) {
    const d = dist(point, linkPos(link).pos);
    if (d < bestDist) {
      best = link;
      bestDist = d;
    }
  }
  return best;
}
