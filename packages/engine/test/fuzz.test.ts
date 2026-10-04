import { expect, test } from 'vitest';
import { createGame, apply, validate, legalActions, score } from '../src/index';
import type { GameState, Industry, PlayerId } from '../src/types';
import { nextRandom } from '../src/rng';
import { initialMatStack } from '../src/data/industries';
import { deepFreeze } from './helpers';

// Все 6 отраслей игры (см. legal.ts ALL_INDUSTRIES) — используется только
// для перебора в инварианте T2 ниже, поэтому список не импортируется из
// engine, а держится локально.
const ALL_INDUSTRIES: Industry[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];

/**
 * T2 (final fix wave), spec §4.5 "жетонов не больше выданных": на каждую
 * пару (игрок, отрасль) число жетонов этой отрасли на поле у игрока плюс
 * оставшиеся в его matStack не может превышать число выданных ему в начале
 * партии (initialMatStack(industry).length — одинаково для всех игроков).
 * Строгое неравенство (а не равенство), т.к. жетон, снятый при недоплате
 * дохода (R1, tile-removed) или перестроенный (overbuild), из matStack не
 * возвращается — общее число выданных может законно "убывать".
 */
function assertIssuedInvariant(state: GameState): void {
  const onBoard = new Map<PlayerId, Map<Industry, number>>();
  for (const tile of Object.values(state.tiles)) {
    let byIndustry = onBoard.get(tile.owner);
    if (!byIndustry) {
      byIndustry = new Map();
      onBoard.set(tile.owner, byIndustry);
    }
    byIndustry.set(tile.industry, (byIndustry.get(tile.industry) ?? 0) + 1);
  }
  for (const p of state.players) {
    for (const industry of ALL_INDUSTRIES) {
      const issued = initialMatStack(industry).length;
      const boardCount = onBoard.get(p.id)?.get(industry) ?? 0;
      const remaining = p.matStack[industry].length;
      expect(boardCount + remaining).toBeLessThanOrEqual(issued);
    }
  }
}

test.each([2, 3, 4])('случайная партия до конца, %i игрока', (n) => {
  for (const seed of [1, 2, 3]) {
    let s = createGame(Array.from({ length: n }, (_, i) => `p${i}`), seed);
    let r = { seed: seed * 101 };
    let steps = 0;
    let sawRail = false;
    while (s.phase === 'playing') {
      const p = s.turnOrder[s.turnIndex]!;
      const acts = legalActions(s, p);
      expect(acts.length).toBeGreaterThan(0);
      let x: number;
      [x, r] = nextRandom(r);
      const a = acts[Math.floor(x * acts.length)]!;
      expect(validate(s, p, a)).toEqual({ ok: true });
      s = apply(deepFreeze(s), p, a).state;
      if (s.era === 'rail') sawRail = true;
      for (const pl of s.players) expect(pl.money).toBeGreaterThanOrEqual(0);
      expect(s.coalMarket).toBeLessThanOrEqual(14);
      expect(s.ironMarket).toBeLessThanOrEqual(10);
      assertIssuedInvariant(s);
      expect(++steps).toBeLessThan(2000);
    }
    // T2 (final fix wave): партия обязана дойти до эпохи ж/д — иначе
    // fuzz-тест мог бы годами "проходить", даже если игра ломается сразу
    // после конца эпохи каналов (endEra/era transition) и это осталось бы
    // незамеченным.
    expect(sawRail).toBe(true);
    expect(score(s)).toHaveLength(n);
  }
});
