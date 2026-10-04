import { expect, test } from 'vitest';
import { appearedLater, easeOutCubic, progress, tween } from '../src/anim/ease';

test('easeOutCubic: границы 0 и 1, монотонно растёт, быстрее линейной в начале', () => {
  expect(easeOutCubic(0)).toBe(0);
  expect(easeOutCubic(1)).toBe(1);
  let prev = 0;
  for (let i = 1; i <= 10; i++) {
    const v = easeOutCubic(i / 10);
    expect(v).toBeGreaterThanOrEqual(prev);
    prev = v;
  }
  expect(easeOutCubic(0.3)).toBeGreaterThan(0.3);
});

test('progress зажат в [0, 1]', () => {
  expect(progress(1000, 900, 300)).toBe(0);
  expect(progress(1000, 1150, 300)).toBe(0.5);
  expect(progress(1000, 5000, 300)).toBe(1);
});

test('tween интерполирует', () => {
  expect(tween(10, 20, 0)).toBe(10);
  expect(tween(10, 20, 0.5)).toBe(15);
  expect(tween(10, 20, 1)).toBe(20);
});

test('appearedLater: жетоны/связи из первого view не анимируются, новые — да (Review Focus 1)', () => {
  const initial = new Set(['birmingham-0', 'birmingham--oxford']);
  expect(appearedLater(null, 'birmingham-0')).toBe(false);
  expect(appearedLater(initial, 'birmingham-0')).toBe(false);
  expect(appearedLater(initial, 'birmingham--oxford')).toBe(false);
  expect(appearedLater(initial, 'dudley-0')).toBe(true);
});
