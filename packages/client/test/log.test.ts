import type { GameEvent } from '@brass/engine';
import { expect, test } from 'vitest';
import { visibleLog } from '../src/hud/Log';

const action = (n: number): GameEvent => ({
  type: 'action',
  player: 'p0',
  action: { type: 'pass', card: `c${n}` },
  text: `ход ${n}`,
});

test('журнал: свежие записи первыми', () => {
  const log = [action(1), action(2), action(3)];
  expect(visibleLog(log).map((e) => (e.type === 'action' ? e.text : ''))).toEqual(['ход 3', 'ход 2', 'ход 1']);
});

test('журнал: служебные события скрыты, не больше 30 записей — самые свежие', () => {
  const log: GameEvent[] = [
    ...Array.from({ length: 40 }, (_, i) => action(i)),
    { type: 'income', player: 'p0', amount: 3 },
  ];
  const visible = visibleLog(log);
  expect(visible).toHaveLength(30);
  expect(visible[0]).toEqual(action(39));
  expect(visible.some((e) => e.type === 'income')).toBe(false);
});
