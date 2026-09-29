import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { ironBuyCost } from '../src/data/tracks';
import { card, deepFreeze, game, patchPlayer, withHand } from './helpers';

test('develop: 1 отрасль — снимает верхний жетон стека, тратит железо с рынка', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'develop' as const, card: c.id, industries: ['coal' as const], iron: [{ kind: 'market' as const }] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });

  const before = s.players.find((x) => x.id === p)!;
  const cost = ironBuyCost(s.ironMarket, 1);
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.matStack.coal).toEqual(before.matStack.coal.slice(1));
  expect(after.money).toBe(before.money - cost);
  expect(after.spentThisRound).toBe(cost);
});

test('develop: одну отрасль дважды подряд — снимает 2 верхних жетона (второй уже по обновлённому стеку)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const before = s.players.find((x) => x.id === p)!;
  const action = {
    type: 'develop' as const,
    card: c.id,
    industries: ['coal' as const, 'coal' as const],
    iron: [{ kind: 'market' as const }, { kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.matStack.coal).toEqual(before.matStack.coal.slice(2));
});

test('develop: 2 разные отрасли за раз', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const before = s.players.find((x) => x.id === p)!;
  const action = {
    type: 'develop' as const,
    card: c.id,
    industries: ['coal' as const, 'iron' as const],
    iron: [{ kind: 'market' as const }, { kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
  const { state } = apply(s, p, action);
  const after = state.players.find((x) => x.id === p)!;
  expect(after.matStack.coal).toEqual(before.matStack.coal.slice(1));
  expect(after.matStack.iron).toEqual(before.matStack.iron.slice(1));
});

test('develop: 0 или 3 отрасли — нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c1 = card('industry', ['coal']);
  const s1 = withHand(s0, p, [c1]);
  expect(validate(s1, p, { type: 'develop' as const, card: c1.id, industries: [], iron: [] })).toMatchObject({
    ok: false,
  });

  const c2 = card('industry', ['coal']);
  const s2 = withHand(s0, p, [c2]);
  expect(
    validate(s2, p, {
      type: 'develop' as const,
      card: c2.id,
      industries: ['coal' as const, 'iron' as const, 'brewery' as const],
      iron: [{ kind: 'market' as const }, { kind: 'market' as const }, { kind: 'market' as const }],
    }),
  ).toMatchObject({ ok: false });
});

test('develop: жетон с символом лампочки (canDevelop=false) развить нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  // pottery уровня 1 (верх стека по умолчанию) — canDevelop:false.
  const c = card('industry', ['pottery']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'develop' as const, card: c.id, industries: ['pottery' as const], iron: [{ kind: 'market' as const }] };
  const result = validate(s, p, action);
  expect(result).toMatchObject({ ok: false });
  // R7 (final fix wave): reason на русском без сырого id 'pottery'.
  expect((result as { ok: false; reason: string }).reason).toContain('гончарная мастерская');
  expect((result as { ok: false; reason: string }).reason).not.toContain('pottery');
});

test('develop: пустой стек отрасли — нельзя', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  const before = s0.players.find((x) => x.id === p)!;
  s0 = patchPlayer(s0, p, { matStack: { ...before.matStack, coal: [] } });
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'develop' as const, card: c.id, industries: ['coal' as const], iron: [{ kind: 'market' as const }] };
  const result = validate(s, p, action);
  expect(result).toMatchObject({ ok: false });
  // R7 (final fix wave): reason на русском без сырого id 'coal'.
  expect((result as { ok: false; reason: string }).reason).toContain('угольная шахта');
  expect((result as { ok: false; reason: string }).reason).not.toContain('"coal"');
});

test('develop: одну и ту же отрасль дважды, но в стеке остался только 1 жетон — второе развитие отклоняется', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  const before = s0.players.find((x) => x.id === p)!;
  s0 = patchPlayer(s0, p, { matStack: { ...before.matStack, coal: [before.matStack.coal[0]!] } });
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'develop' as const,
    card: c.id,
    industries: ['coal' as const, 'coal' as const],
    iron: [{ kind: 'market' as const }, { kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('develop: неверное число источников железа — нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'develop' as const,
    card: c.id,
    industries: ['coal' as const, 'iron' as const],
    iron: [{ kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('develop: не хватает денег на покупку железа с рынка — нельзя', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = patchPlayer(s0, p, { money: 0 });
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'develop' as const, card: c.id, industries: ['coal' as const], iron: [{ kind: 'market' as const }] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('develop: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = deepFreeze(withHand(s0, p, [c]));
  const action = { type: 'develop' as const, card: c.id, industries: ['coal' as const], iron: [{ kind: 'market' as const }] };
  expect(() => apply(s, p, action)).not.toThrow();
});
