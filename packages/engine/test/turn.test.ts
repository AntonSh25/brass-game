import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { game, patchPlayer } from './helpers';
import { payIncome } from '../src/turn';
import type { GameState } from '../src/types';

const handCard = (s: GameState, p: string, i = 0) => s.players.find((x) => x.id === p)!.hand[i]!.id;

test('не твой ход', () => {
  const s = game(2);
  const other = s.turnOrder[1]!;
  expect(validate(s, other, { type: 'pass', card: handCard(s, other) })).toMatchObject({ ok: false });
});

test('первый раунд — 1 действие, ход переходит, рука добирается до 8', () => {
  const s = game(2);
  const p = s.turnOrder[0]!;
  const { state } = apply(s, p, { type: 'pass', card: handCard(s, p) });
  expect(state.turnOrder[state.turnIndex]).not.toBe(p);
  expect(state.players.find((x) => x.id === p)!.hand).toHaveLength(8);
});

test('порядок следующего раунда — по потраченным деньгам, при равенстве сохраняется', () => {
  let s = game(3);
  const [a, b, c] = s.turnOrder as [string, string, string];
  s = apply(s, a, { type: 'pass', card: handCard(s, a) }).state;
  s = apply(s, b, { type: 'pass', card: handCard(s, b) }).state;
  s = patchPlayer(s, a, { spentThisRound: 5 });
  s = apply(s, c, { type: 'pass', card: handCard(s, c) }).state;
  expect(s.turnOrder).toEqual([b, c, a]);
  expect(s.round).toBe(2);
  expect(s.actionsLeft).toBe(2);
  expect(s.players.every((p) => p.spentThisRound === 0)).toBe(true);
});

test('отрицательный доход без денег и жетонов: деньги не в минус, теряются ОП', () => {
  let s = game(2);
  s = patchPlayer(s, 'p0', { money: 0, incomePos: 7, vp: 10 }); // уровень −3
  const r = payIncome(s, 'p0').state.players[0]!;
  expect(r.money).toBe(0);
  expect(r.vp).toBe(7);
});
