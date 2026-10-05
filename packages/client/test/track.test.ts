import { expect, test } from 'vitest';
import { stackOffset, trackPos, TRACK_PX } from '../src/layout/track';

test('шкала прогресса: 100 делений внутри поля', () => {
  expect(TRACK_PX).toHaveLength(100);
  for (let n = 0; n < 100; n++) {
    const [x, , z] = trackPos(n);
    expect(Math.abs(x)).toBeLessThan(5);
    expect(Math.abs(z)).toBeLessThan(5);
  }
});

test('соседние деления рядом (кроме углов), порядок по периметру', () => {
  const corners = new Set([24, 48, 72]);
  for (let n = 0; n < 99; n++) {
    const [x1, , z1] = trackPos(n);
    const [x2, , z2] = trackPos(n + 1);
    const d = Math.hypot(x2 - x1, z2 - z1);
    expect(d).toBeGreaterThan(0.2);
    if (!corners.has(n)) expect(d).toBeLessThan(0.65);
  }
  // 0 — внизу слева, 25 — сверху слева, 49 — сверху справа, 73 — снизу справа
  const [x0, , z0] = trackPos(0);
  const [x25, , z25] = trackPos(25);
  const [x49, , z49] = trackPos(49);
  const [x73, , z73] = trackPos(73);
  expect(x0).toBeLessThan(-4.5);
  expect(z0).toBeGreaterThan(3.5);
  expect(z25).toBeLessThan(-4.5);
  expect(x25).toBeLessThan(-3.5);
  expect(x49).toBeGreaterThan(4.5);
  expect(z49).toBeLessThan(-3.5);
  expect(z73).toBeGreaterThan(4.5);
  expect(x73).toBeGreaterThan(3.5);
});

test('ОП больше 99 идут на второй круг (Review Focus 1)', () => {
  expect(trackPos(100)).toEqual(trackPos(0));
  expect(trackPos(137)).toEqual(trackPos(37));
});

test('stackOffset: один маркер — без смещения, несколько — разные точки (Review Focus 2)', () => {
  expect(stackOffset(0, 1)).toEqual([0, 0]);
  const pts = [0, 1, 2, 3].map((i) => stackOffset(i, 4).join(','));
  expect(new Set(pts).size).toBe(4);
});
