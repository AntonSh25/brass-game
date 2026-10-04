import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { easeOutCubic, progress, tween } from './ease';

/**
 * Анимация появления: вызывает `apply(k)` с k от 0 до 1 (ease-out) в течение
 * `durationMs` после монтирования; при `enabled === false` (на момент
 * монтирования) сразу `apply(1)`. Мутирует сцену через `apply` — без
 * setState и аллокаций в кадре.
 */
export function useAppear(enabled: boolean, durationMs: number, apply: (k: number) => void): void {
  const [active] = useState(enabled);
  const start = useRef<number | null>(null);
  const done = useRef(!active);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useLayoutEffect(() => {
    applyRef.current(active ? 0 : 1);
  }, [active]);

  useFrame(() => {
    if (done.current) return;
    const now = performance.now();
    if (start.current === null) start.current = now;
    const k = easeOutCubic(progress(start.current, now, durationMs));
    applyRef.current(k);
    if (k >= 1) done.current = true;
  });
}

/** Анимация при смене `value` после монтирования (например, переворот жетона): `apply(k)`, k 0 → 1. */
export function useChangeAnimation<T>(value: T, durationMs: number, apply: (k: number) => void): void {
  const prev = useRef(value);
  const start = useRef<number | null>(null);
  const running = useRef(false);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useLayoutEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    running.current = true;
    start.current = null;
    applyRef.current(0);
  }, [value]);

  useFrame(() => {
    if (!running.current) return;
    const now = performance.now();
    if (start.current === null) start.current = now;
    const k = easeOutCubic(progress(start.current, now, durationMs));
    applyRef.current(k);
    if (k >= 1) running.current = false;
  });
}

/** Число, плавно «докручивающееся» до `value` за `durationMs` (для денег/ОП в HUD). */
export function useTicker(value: number, durationMs = 500): number {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const begin = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const k = easeOutCubic(progress(begin, now, durationMs));
      const next = Math.round(tween(from, value, k));
      shownRef.current = next;
      setShown(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return shown;
}
