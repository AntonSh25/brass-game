import { expect, test } from 'vitest';
import { createGame, apply, validate, legalActions, score } from '../src/index';
import { nextRandom } from '../src/rng';
import { deepFreeze } from './helpers';

test.each([2, 3, 4])('случайная партия до конца, %i игрока', (n) => {
  for (const seed of [1, 2, 3]) {
    let s = createGame(Array.from({ length: n }, (_, i) => `p${i}`), seed);
    let r = { seed: seed * 101 };
    let steps = 0;
    while (s.phase === 'playing') {
      const p = s.turnOrder[s.turnIndex]!;
      const acts = legalActions(s, p);
      expect(acts.length).toBeGreaterThan(0);
      let x: number;
      [x, r] = nextRandom(r);
      const a = acts[Math.floor(x * acts.length)]!;
      expect(validate(s, p, a)).toEqual({ ok: true });
      s = apply(deepFreeze(s), p, a).state;
      for (const pl of s.players) expect(pl.money).toBeGreaterThanOrEqual(0);
      expect(s.coalMarket).toBeLessThanOrEqual(14);
      expect(s.ironMarket).toBeLessThanOrEqual(10);
      expect(++steps).toBeLessThan(2000);
    }
    expect(score(s)).toHaveLength(n);
  }
});
