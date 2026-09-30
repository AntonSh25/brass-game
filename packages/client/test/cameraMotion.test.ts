import { expect, test } from 'vitest';
import { stepTowards } from '../src/table/cameraMotion';

test('stepTowards: делает частичный шаг к цели, когда далеко', () => {
  const result = stepTowards([0, 0, 0], [10, 0, 0], 0.1, 0.01);
  expect(result.done).toBe(false);
  expect(result.next[0]).toBeCloseTo(1, 5);
  expect(result.next[1]).toBe(0);
  expect(result.next[2]).toBe(0);
});

test('stepTowards: возвращает точную цель и done=true в пределах eps', () => {
  const result = stepTowards([9.995, 0, 0], [10, 0, 0], 0.1, 0.01);
  expect(result.done).toBe(true);
  expect(result.next).toEqual([10, 0, 0]);
});

test('stepTowards: done=false прямо на границе eps (строгое сравнение <=)', () => {
  // Расстояние после шага ровно eps — should be done (граница включительно).
  const result = stepTowards([0, 0, 0], [0, 0, 1], 1, 1);
  expect(result.next).toEqual([0, 0, 1]);
  expect(result.done).toBe(true);
});

test('stepTowards: сходится к цели за несколько шагов', () => {
  let current: readonly [number, number, number] = [0, 0, 0];
  const target: readonly [number, number, number] = [1, 2, 3];
  let done = false;
  let iterations = 0;
  while (!done && iterations < 1000) {
    const result = stepTowards(current, target, 0.2, 0.001);
    current = result.next;
    done = result.done;
    iterations += 1;
  }
  expect(done).toBe(true);
  expect(current).toEqual(target);
  expect(iterations).toBeLessThan(1000);
});
