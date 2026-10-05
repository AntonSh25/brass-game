import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { deepFreeze, game, patchPlayer, withHand, withTile } from './helpers';
import { afterAction, endRound, payIncome } from '../src/turn';
import type { Card, GameState } from '../src/types';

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

// R1 (final fix wave), RULES p.6 "Вы забираете себе все деньги, которые,
// возможно, остались после выплаты банку": продажа последнего жетона может
// принести больше денег, чем нужно на погашение долга — остаток игрок
// оставляет себе, а не теряет. Движок сам выбирает самый дешёвый жетон
// (MVP — выбор игрока не поддержан), но событие о снятии жетона обязано
// быть эмитировано.
test('R1: доход −1, £0, один жетон cotton I (£12→revenue £6) — остаток £5 остаётся у игрока, жетон снят, событие эмитировано', () => {
  let s = game(2);
  s = patchPlayer(s, 'p0', { money: 0, incomePos: 9, vp: 10 }); // incomeLevel(9) = −1
  s = withTile(s, 'birmingham-0', { owner: 'p0', industry: 'cotton', level: 1, flipped: false, resources: 0 });
  const { state, events } = payIncome(s, 'p0');
  const p = state.players.find((x) => x.id === 'p0')!;
  expect(p.money).toBe(5); // revenue 6 − долг 1 = остаток 5, забирает себе
  expect(p.vp).toBe(10); // ОП не тронуты — долг полностью покрыт
  expect(state.tiles['birmingham-0']).toBeUndefined();
  expect(events).toContainEqual({ type: 'tile-removed', slot: 'birmingham-0', reason: 'shortfall' });
});

test('endRound: новый раунд не начинается с игрока с пустой рукой (Review fix round 1)', () => {
  const s0 = game(2);
  const [a, b] = s0.turnOrder as [string, string];
  // Колода пуста, но не все руки пусты (у b есть карты) — isEraOver === false,
  // endRound должен пойти по обычному пути, а не в endEra.
  let s = { ...s0, deck: [] as Card[] };
  s = withHand(s, a, []); // рука a опустела (например, после хода в конце эпохи)
  s = patchPlayer(s, a, { spentThisRound: 0 });
  s = patchPlayer(s, b, { spentThisRound: 1 }); // a сортируется первым (по возрастанию)
  const { state } = endRound(s);
  expect(state.turnOrder[0]).toBe(a); // порядок хода как и ожидалось — a первый
  expect(state.players.find((x) => x.id === a)!.hand).toHaveLength(0);
  // но ходить должен b — единственный, у кого есть карты
  expect(state.turnOrder[state.turnIndex]).toBe(b);
  expect(state.players.find((x) => x.id === b)!.hand.length).toBeGreaterThan(0);
});

// ---------- T1 (final fix wave): чистота afterAction/endRound/payIncome ----------

test('afterAction: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const s = deepFreeze(s0);
  expect(() => afterAction(s)).not.toThrow();
});

test('endRound: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const [a, b] = s0.turnOrder as [string, string];
  let s = { ...s0, deck: [] as Card[] };
  s = withHand(s, a, []);
  s = patchPlayer(s, a, { spentThisRound: 0 });
  s = patchPlayer(s, b, { spentThisRound: 1 });
  s = deepFreeze(s);
  expect(() => endRound(s)).not.toThrow();
});

test('payIncome: движок не мутирует входной state (deepFreeze)', () => {
  let s = game(2);
  s = patchPlayer(s, 'p0', { money: 0, incomePos: 7, vp: 10 });
  s = withTile(s, 'birmingham-0', { owner: 'p0', industry: 'coal', level: 1, resources: 0, flipped: false });
  s = deepFreeze(s);
  expect(() => payIncome(s, 'p0')).not.toThrow();
});

test('round-end несёт номер закончившегося раунда, а не нового', () => {
  const s = { ...game(2), round: 3 } as GameState;
  const { state, events } = endRound(s);
  expect(state.round).toBe(4);
  expect(events.find((e) => e.type === 'round-end')).toMatchObject({ type: 'round-end', round: 3 });
});
