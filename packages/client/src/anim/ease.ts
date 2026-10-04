// Чистые функции анимаций (без three.js/React) — покрыты test/ease.test.ts.

export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/** Доля пройденной анимации в момент `now`, зажатая в [0, 1]. */
export function progress(start: number, now: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  return Math.min(1, Math.max(0, (now - start) / durationMs));
}

export function tween(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * Анимировать ли появление фишки `id`: только если её не было в первом
 * отрисованном `view` (`initialIds`). При входе или переподключении стол
 * появляется сразу, без «дождя» жетонов; `null` — первого view ещё нет.
 */
export function appearedLater(initialIds: ReadonlySet<string> | null, id: string): boolean {
  return initialIds !== null && !initialIds.has(id);
}
