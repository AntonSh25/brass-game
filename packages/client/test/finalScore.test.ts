import { createGame, viewFor } from '@brass/engine';
import type { GameEvent, PlayerView } from '@brass/engine';
import { expect, test } from 'vitest';
import { finalRows, lastEraEnd } from '../src/hud/finalScore';

function viewWith(patch: (v: PlayerView) => PlayerView): PlayerView {
  const state = createGame(['a', 'b', 'c'], 1);
  return patch(viewFor(state, 'a'));
}

function setPlayers(v: PlayerView, stats: Record<string, { vp: number; incomePos: number; money: number }>): PlayerView {
  return { ...v, players: v.players.map((p) => ({ ...p, ...stats[p.id] })) };
}

test('места по ОП; равенство ОП решает доход, затем деньги (Review Focus 4)', () => {
  const view = viewWith((v) =>
    setPlayers(v, {
      a: { vp: 50, incomePos: 30, money: 5 },
      b: { vp: 60, incomePos: 10, money: 0 },
      c: { vp: 50, incomePos: 30, money: 9 },
    }),
  );
  const rows = finalRows(view);
  expect(rows.map((r) => r.playerId)).toEqual(['b', 'c', 'a']);
  expect(rows.map((r) => r.place)).toEqual([1, 2, 3]);
});

test('ОП за эпохи берутся из событий era-end журнала', () => {
  const log: GameEvent[] = [
    { type: 'era-end', era: 'canal', vp: { a: 12, b: 7, c: 0 } },
    { type: 'era-end', era: 'rail', vp: { a: 30, b: 41, c: 5 } },
  ];
  const view = viewWith((v) => ({ ...v, log }));
  const a = finalRows(view).find((r) => r.playerId === 'a')!;
  expect(a.canalVp).toBe(12);
  expect(a.railVp).toBe(30);
});

test('без era-end в журнале — 0 за эпохи', () => {
  const view = viewWith((v) => ({ ...v, log: [] }));
  for (const row of finalRows(view)) {
    expect(row.canalVp).toBe(0);
    expect(row.railVp).toBe(0);
  }
});

test('lastEraEnd — последнее событие конца эпохи или null', () => {
  expect(lastEraEnd([])).toBeNull();
  const log: GameEvent[] = [
    { type: 'era-end', era: 'canal', vp: { a: 1 } },
    { type: 'income', player: 'a', amount: 3 },
  ];
  expect(lastEraEnd(log)).toEqual({ index: 0, era: 'canal', vp: { a: 1 } });
});
