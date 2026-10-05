import { expect, test } from 'vitest';
import { CARD_FRAMES, TURN_ORDER_SPOTS, trayLayout } from '../src/layout/tableSpots';

test('лотки: по одному на игрока, свой — у ближнего края (Review Focus 4)', () => {
  for (const ids of [['p0', 'p1'], ['p0', 'p1', 'p2'], ['p0', 'p1', 'p2', 'p3']]) {
    for (const me of ids) {
      const trays = trayLayout(ids, me);
      expect(trays).toHaveLength(ids.length);
      const mine = trays.find((t) => t.playerId === me)!;
      expect(mine.center[1]).toBeGreaterThan(5.5); // ближний край стола: +z, к камере
      const centers = new Set(trays.map((t) => t.center.join(',')));
      expect(centers.size).toBe(ids.length);
    }
  }
});

test('лотки лежат вне поля (поле 10×10 с рамкой)', () => {
  for (const t of trayLayout(['p0', 'p1', 'p2', 'p3'], 'p2')) {
    expect(Math.max(Math.abs(t.center[0]), Math.abs(t.center[1]))).toBeGreaterThan(5.4);
  }
});

test('4 места порядка хода и 3 рамки карт — внутри поля', () => {
  expect(TURN_ORDER_SPOTS).toHaveLength(4);
  expect(CARD_FRAMES).toHaveLength(3);
  for (const [x, , z] of [...TURN_ORDER_SPOTS, ...CARD_FRAMES]) {
    expect(Math.abs(x)).toBeLessThan(5);
    expect(Math.abs(z)).toBeLessThan(5);
  }
});
