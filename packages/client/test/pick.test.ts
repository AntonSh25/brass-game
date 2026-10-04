import { expect, test } from 'vitest';
import { isClickNotDrag, pickTarget } from '../src/table/pick';
import { linkPos, slotPos } from '../src/layout/layout';

const targets = (slots: string[], links: string[] = []) => ({ slots, links, selectedSlots: [], selectedLinks: [] });

test('isClickNotDrag: без сдвига и при сдвиге до 5 px — клик, дальше — перетаскивание (Review Focus 2)', () => {
  expect(isClickNotDrag({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe(true);
  expect(isClickNotDrag({ x: 10, y: 10 }, { x: 13, y: 14 })).toBe(true);
  expect(isClickNotDrag({ x: 10, y: 10 }, { x: 16, y: 10 })).toBe(false);
});

test('pickTarget: точка на слоте-цели → этот слот', () => {
  expect(pickTarget(slotPos('birmingham-0'), targets(['birmingham-0']))).toBe('birmingham-0');
});

test('pickTarget: точка на слоте, который не цель → null', () => {
  expect(pickTarget(slotPos('birmingham-0'), targets([]))).toBeNull();
});

test('pickTarget: связь-цель под точкой → id связи', () => {
  expect(pickTarget(linkPos('belper--derby').pos, targets([], ['belper--derby']))).toBe('belper--derby');
});

test('pickTarget: цель далеко от точки → null', () => {
  expect(pickTarget([100, 0, 100], targets(['birmingham-0'], ['belper--derby']))).toBeNull();
});

test('pickTarget: из двух целей выбирается ближайшая', () => {
  const [x, y, z] = slotPos('birmingham-0');
  expect(pickTarget([x + 0.05, y, z], targets(['birmingham-0'], ['belper--derby']))).toBe('birmingham-0');
});
