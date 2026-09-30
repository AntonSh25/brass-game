/** Точка/вектор в мировых координатах как обычный кортеж (без `three.Vector3`). */
export type Vec3 = readonly [number, number, number];

export interface StepResult {
  /** Новая точка после шага интерполяции (или точно `target`, если попали в `eps`). */
  readonly next: Vec3;
  /** `true`, если `next` находится в пределах `eps` от `target` — анимацию можно остановить. */
  readonly done: boolean;
}

/**
 * Один шаг линейной интерполяции `current` → `target` с коэффициентом
 * `alpha` (0..1 за кадр). Если результат оказывается в пределах `eps` от
 * `target` (по евклидовому расстоянию), возвращает точный `target` и
 * `done: true` — иначе промежуточную точку и `done: false`.
 *
 * Чистая функция без побочных эффектов и без `three.js` — используется в
 * `CameraRig` (`Table.tsx`) для анимации камеры/цели `OrbitControls` между
 * пресетами (`T`/`R`), не завязываясь на `Vector3.lerp`, чтобы условие
 * остановки анимации было тестируемо отдельно от рендер-цикла.
 */
export function stepTowards(current: Vec3, target: Vec3, alpha: number, eps: number): StepResult {
  const next: Vec3 = [
    current[0] + (target[0] - current[0]) * alpha,
    current[1] + (target[1] - current[1]) * alpha,
    current[2] + (target[2] - current[2]) * alpha,
  ];

  const dx = target[0] - next[0];
  const dy = target[1] - next[1];
  const dz = target[2] - next[2];
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq <= eps * eps) {
    return { next: target, done: true };
  }
  return { next, done: false };
}
