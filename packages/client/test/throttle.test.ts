import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { throttle } from '../src/net/throttle';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test('throttle: первый вызов проходит немедленно (leading)', () => {
  const fn = vi.fn();
  const throttled = throttle(fn, 50);

  throttled(1);

  expect(fn).toHaveBeenCalledTimes(1);
  expect(fn).toHaveBeenCalledWith(1);
});

test('throttle: вызовы внутри окна подавляются, но последний доходит по истечении окна (trailing)', () => {
  const fn = vi.fn();
  const throttled = throttle(fn, 50);

  throttled(1);
  vi.advanceTimersByTime(10);
  throttled(2);
  vi.advanceTimersByTime(10);
  throttled(3);

  expect(fn).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(30);

  expect(fn).toHaveBeenCalledTimes(2);
  expect(fn).toHaveBeenLastCalledWith(3);
});

test('throttle: без вызовов внутри окна лишнего trailing-вызова не происходит', () => {
  const fn = vi.fn();
  const throttled = throttle(fn, 50);

  throttled(1);
  vi.advanceTimersByTime(200);

  expect(fn).toHaveBeenCalledTimes(1);
});

test('throttle: новый вызов после окончания окна снова leading (немедленный)', () => {
  const fn = vi.fn();
  const throttled = throttle(fn, 50);

  throttled(1);
  vi.advanceTimersByTime(60);
  throttled(2);

  expect(fn).toHaveBeenCalledTimes(2);
  expect(fn).toHaveBeenLastCalledWith(2);
});

test('throttle: не чаще предельной частоты при частом потоке вызовов', () => {
  const fn = vi.fn();
  const throttled = throttle(fn, 50);

  for (let i = 0; i < 100; i++) {
    throttled(i);
    vi.advanceTimersByTime(5);
  }
  // хвостовой вызов ещё может быть в очереди — досчитываем окно до конца
  vi.advanceTimersByTime(50);

  // 100 вызовов за 500мс при окне 50мс — не более ~10-11 фактических вызовов
  expect(fn.mock.calls.length).toBeLessThanOrEqual(11);
  // и последний фактический вызов несёт последнее значение (99)
  expect(fn).toHaveBeenLastCalledWith(99);
});
