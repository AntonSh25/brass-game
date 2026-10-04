import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { payIncome } from '../src/turn';
import { incomeLevel, maxPosForLevel } from '../src/data/tracks';
import { deepFreeze, game, patchPlayer, withHand, withTile, card } from './helpers';

// ---------- pass ----------

test('pass: карта уходит в discard, событие action присутствует', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const cardId = s0.players.find((x) => x.id === p)!.hand[0]!.id;
  const { state, events } = apply(s0, p, { type: 'pass', card: cardId });
  expect(events.some((e) => e.type === 'action')).toBe(true);
  expect(state.discard.some((c) => c.id === cardId)).toBe(true);
});

test('pass: одинаковые по значению карты — сброс одной не трогает другую', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c1 = card('location', 'birmingham');
  const c2 = card('location', 'birmingham');
  const s = withHand(s0, p, [c1, c2]);
  const { state } = apply(s, p, { type: 'pass', card: c1.id });
  const hand = state.players.find((x) => x.id === p)!.hand;
  expect(hand.some((c) => c.id === c2.id)).toBe(true);
  expect(hand.some((c) => c.id === c1.id)).toBe(false);
});

// ---------- loan ----------

test('loan: +£30, incomePos пересчитывается по формуле уровень−3', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const before = s0.players.find((x) => x.id === p)!;
  const cardId = before.hand[0]!.id;
  const { state } = apply(s0, p, { type: 'loan', card: cardId });
  const after = state.players.find((x) => x.id === p)!;
  expect(after.money).toBe(before.money + 30);
  expect(after.spentThisRound).toBe(0);
  const level = incomeLevel(before.incomePos);
  expect(after.incomePos).toBe(maxPosForLevel(level - 3));
});

test('loan: разрешён на границе уровня −7', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const s = patchPlayer(s0, p, { incomePos: maxPosForLevel(-7) });
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  expect(validate(s, p, { type: 'loan', card: cardId })).toMatchObject({ ok: true });
});

test('loan: запрет при уровне дохода ниже −7', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const s = patchPlayer(s0, p, { incomePos: maxPosForLevel(-8) });
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  expect(validate(s, p, { type: 'loan', card: cardId })).toMatchObject({ ok: false });
});

// ---------- scout ----------

test('scout: сброс 3 карт, +1 джокер-локация +1 джокер-предприятие, стопки уменьшаются', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const a = card('location', 'a');
  const b = card('location', 'b');
  const c = card('industry', ['cotton']);
  const s = withHand(s0, p, [a, b, c]);
  const beforeL = s.wildLocations.length;
  const beforeI = s.wildIndustries.length;
  const { state } = apply(s, p, { type: 'scout', cards: [a.id, b.id, c.id] });
  const hand = state.players.find((x) => x.id === p)!.hand;
  expect(hand.some((h) => h.kind === 'wild-location')).toBe(true);
  expect(hand.some((h) => h.kind === 'wild-industry')).toBe(true);
  expect(hand.some((h) => h.id === a.id)).toBe(false);
  expect(hand.some((h) => h.id === b.id)).toBe(false);
  expect(hand.some((h) => h.id === c.id)).toBe(false);
  expect(state.wildLocations.length).toBe(beforeL - 1);
  expect(state.wildIndustries.length).toBe(beforeI - 1);
});

test('scout: запрет при джокере в руке', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const wild = card('wild-location');
  const a = card('location', 'a');
  const b = card('location', 'b');
  const c = card('industry', ['cotton']);
  const s = withHand(s0, p, [wild, a, b, c]);
  expect(validate(s, p, { type: 'scout', cards: [a.id, b.id, c.id] })).toMatchObject({ ok: false });
});

test('scout: запрет при пустой стопке джокеров', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const a = card('location', 'a');
  const b = card('location', 'b');
  const c = card('industry', ['cotton']);
  const s = withHand({ ...s0, wildLocations: [] }, p, [a, b, c]);
  expect(validate(s, p, { type: 'scout', cards: [a.id, b.id, c.id] })).toMatchObject({ ok: false });
});

test('scout: запрет при менее чем 3 разных картах в руке', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const a = card('location', 'a');
  const b = card('location', 'b');
  const s = withHand(s0, p, [a, b]);
  expect(validate(s, p, { type: 'scout', cards: [a.id, b.id, a.id] })).toMatchObject({ ok: false });
});

// ---------- T1 (final fix wave): чистота pass/loan/scout ----------

test('pass: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const s = deepFreeze(s0);
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  expect(() => apply(s, p, { type: 'pass', card: cardId })).not.toThrow();
});

test('loan: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const s = deepFreeze(s0);
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  expect(() => apply(s, p, { type: 'loan', card: cardId })).not.toThrow();
});

test('scout: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const a = card('location', 'a');
  const b = card('location', 'b');
  const c = card('industry', ['cotton']);
  const s = deepFreeze(withHand(s0, p, [a, b, c]));
  expect(() => apply(s, p, { type: 'scout', cards: [a.id, b.id, c.id] })).not.toThrow();
});

// ---------- доход: продажа жетона при нехватке денег ----------

test('доход в минус, денег не хватает: продаётся самый дешёвый жетон игрока за floor(cost.money/2)', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', { owner: p, industry: 'coal', level: 1, resources: 0, flipped: false });
  s0 = patchPlayer(s0, p, { money: 0, incomePos: 7, vp: 10 }); // уровень −3, долг £3
  const { state } = payIncome(s0, p);
  const pl = state.players.find((x) => x.id === p)!;
  // coal level 1: cost.money = 5 -> выручка floor(5/2) = 2; остаток долга 1 -> −1 ОП
  expect(state.tiles['birmingham-0']).toBeUndefined();
  expect(pl.money).toBe(0);
  expect(pl.vp).toBe(9);
});
