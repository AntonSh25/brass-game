import { expect, test } from 'vitest';
import { nextRandom, shuffle } from '../src/rng';
test('детерминирован', () => {
  const [a] = nextRandom({ seed: 42 }); const [b] = nextRandom({ seed: 42 });
  expect(a).toBe(b); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThan(1);
});
test('shuffle — перестановка и не мутирует вход', () => {
  const src = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
  const [out, rng2] = shuffle(src, { seed: 7 });
  expect([...out].sort()).toEqual([...src]);
  expect(rng2.seed).not.toBe(7);
  expect(shuffle(src, { seed: 7 })[0]).toEqual(out);
});
