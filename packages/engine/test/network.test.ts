import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import type { GameState, PlacedTile } from '../src/types';
import { card, deepFreeze, game, patchPlayer, withHand, withLink, withTile } from './helpers';

const tile = (industry: PlacedTile['industry'], owner: string, resources: number, level = 1): PlacedTile => ({
  owner,
  industry,
  level,
  flipped: false,
  resources,
});

const rail = (state: GameState): GameState => ({ ...state, era: 'rail' as const });

// ---------- эпоха каналов ----------

test('network(канал): ровно 1 канал, £3, обе точки помечены canal=true', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = { type: 'network' as const, card: c.id, links: ['birmingham--worcester'], coal: [], beer: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });

  const before = s.players.find((x) => x.id === p)!.money;
  const { state } = apply(s, p, action);
  expect(state.links['birmingham--worcester']).toBe(p);
  expect(state.players.find((x) => x.id === p)!.money).toBe(before - 3);
  expect(state.players.find((x) => x.id === p)!.spentThisRound).toBe(3);
  expect(state.players.find((x) => x.id === p)!.hasBuiltOrLinked).toBe(true);
});

test('network(канал): 2 связи за раз нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--worcester', 'birmingham--dudley'],
    coal: [],
    beer: [],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(канал): линия без canal=true (rail-only) отклоняется', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  // birmingham--redditch: RAIL_ONLY
  const action = { type: 'network' as const, card: c.id, links: ['birmingham--redditch'], coal: [], beer: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(канал): уголь/пиво должны быть пустыми', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--worcester'],
    coal: [{ kind: 'market' as const }],
    beer: [],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network: занятая связь — нельзя', () => {
  let s0 = game(2);
  const [p0, p1] = s0.turnOrder as [string, string];
  s0 = withLink(s0, 'birmingham--worcester', p1);
  const c = card('location', 'birmingham');
  const s = withHand(s0, p0, [c]);
  const action = { type: 'network' as const, card: c.id, links: ['birmingham--worcester'], coal: [], beer: [] };
  expect(validate(s, p0, action)).toMatchObject({ ok: false });
});

test('network: дублирующиеся id связей в одном действии — нельзя', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'birmingham--dudley'],
    coal: [{ kind: 'market' as const }, { kind: 'market' as const }],
    beer: [],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network: пустая сеть (hasBuiltOrLinked=false) — первая связь может идти куда угодно', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  expect(s0.players.find((x) => x.id === p)!.hasBuiltOrLinked).toBe(false);
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  // worcester--gloucester — никак не связано ни с чем принадлежащим игроку
  const action = { type: 'network' as const, card: c.id, links: ['gloucester--worcester'], coal: [], beer: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});

test('network: непустая сеть — связь должна примыкать к сети игрока', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));

  const cBad = card('location', 'birmingham');
  const sBad = withHand(s0, p, [cBad]);
  const bad = { type: 'network' as const, card: cBad.id, links: ['gloucester--worcester'], coal: [], beer: [] };
  expect(validate(sBad, p, bad)).toMatchObject({ ok: false });

  const cGood = card('location', 'birmingham');
  const sGood = withHand(s0, p, [cGood]);
  const good = { type: 'network' as const, card: cGood.id, links: ['birmingham--worcester'], coal: [], beer: [] };
  expect(validate(sGood, p, good)).toMatchObject({ ok: true });
});

// ---------- эпоха железных дорог ----------

test('network(ж/д): 1 связь = £5 + 1 уголь', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'dudley-0', tile('coal', p, 2));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley'],
    coal: [{ kind: 'tile' as const, slot: 'dudley-0' }],
    beer: [],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });

  const before = s.players.find((x) => x.id === p)!.money;
  const { state } = apply(s, p, action);
  expect(state.links['birmingham--dudley']).toBe(p);
  expect(state.players.find((x) => x.id === p)!.money).toBe(before - 5);
  expect(state.tiles['dudley-0']!.resources).toBe(1);
});

test('network(ж/д): линия без rail=true (canal-only) отклоняется', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'burton-on-trent-0', tile('manufacturer', p, 0));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  // burton-on-trent--walsall: CANAL_ONLY
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['burton-on-trent--walsall'],
    coal: [{ kind: 'market' as const }],
    beer: [],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(ж/д): 2 связи = £15 + 2 угля + 1 пиво, вторая может примыкать к первой новой связи', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'dudley-0', tile('coal', p, 2));
  s0 = withTile(s0, 'stone-0', tile('brewery', p, 1));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'dudley--wolverhampton'],
    coal: [
      { kind: 'tile' as const, slot: 'dudley-0' },
      { kind: 'tile' as const, slot: 'dudley-0' },
    ],
    beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });

  const before = s.players.find((x) => x.id === p)!.money;
  const { state } = apply(s, p, action);
  expect(state.links['birmingham--dudley']).toBe(p);
  expect(state.links['dudley--wolverhampton']).toBe(p);
  expect(state.players.find((x) => x.id === p)!.money).toBe(before - 15);
  expect(state.tiles['dudley-0']!.resources).toBe(0);
  expect(state.tiles['dudley-0']!.flipped).toBe(true);
  expect(state.tiles['stone-0']!.resources).toBe(0);
  expect(state.players.find((x) => x.id === p)!.hasBuiltOrLinked).toBe(true);
});

test('network(ж/д): пустая сеть — первая связь куда угодно, вторая примыкает к первой (не к пустой сети)', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'coalbrookdale-2', tile('coal', p, 2));
  s0 = withTile(s0, 'stone-0', tile('brewery', p, 1));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['coalbrookdale--wolverhampton', 'dudley--wolverhampton'],
    coal: [
      { kind: 'tile' as const, slot: 'coalbrookdale-2' },
      { kind: 'tile' as const, slot: 'coalbrookdale-2' },
    ],
    beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});

test('network(ж/д): вторая связь не примыкает ни к сети, ни к первой — нельзя', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'dudley-0', tile('coal', p, 2));
  s0 = withTile(s0, 'stone-0', tile('brewery', p, 1));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'stoke-on-trent--warrington'],
    coal: [
      { kind: 'tile' as const, slot: 'dudley-0' },
      { kind: 'market' as const },
    ],
    beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(ж/д): вторая связь, использующая шахту, опустошённую первой связью — нельзя', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'dudley-0', tile('coal', p, 1)); // всего 1 куб — первая связь его исчерпает
  s0 = withTile(s0, 'stone-0', tile('brewery', p, 1));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'dudley--wolverhampton'],
    coal: [
      { kind: 'tile' as const, slot: 'dudley-0' },
      { kind: 'tile' as const, slot: 'dudley-0' },
    ],
    beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(ж/д): двойная ж/д с недостатком денег из-за рыночного угля — нельзя', () => {
  let s0 = rail(game(2));
  const [p, other] = s0.turnOrder as [string, string];
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'stone-0', tile('brewery', p, 1));
  // birmingham связан с торговцем Оксфорд (участвует при 2 игроках) —
  // рынок угля доступен, своих/чужих шахт на поле нет вовсе.
  s0 = withLink(s0, 'birmingham--oxford', other);
  // £15 (база) + £1 (первый рыночный уголь) = 16 хватает, но второй
  // рыночный уголь дороже (рынок был почат первой покупкой) — не хватает.
  s0 = patchPlayer(s0, p, { money: 16 });
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'dudley--wolverhampton'],
    coal: [{ kind: 'market' as const }, { kind: 'market' as const }],
    beer: [{ kind: 'tile' as const, slot: 'stone-0' }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('network(ж/д): пиво для второй связи нельзя брать с клетки торговца', () => {
  let s0 = rail(game(2));
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-0', tile('cotton', p, 0));
  s0 = withTile(s0, 'dudley-0', tile('coal', p, 2));
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const merchantId = Object.keys(s.merchants)[0]! as keyof typeof s.merchants;
  const action = {
    type: 'network' as const,
    card: c.id,
    links: ['birmingham--dudley', 'dudley--wolverhampton'],
    coal: [
      { kind: 'tile' as const, slot: 'dudley-0' },
      { kind: 'tile' as const, slot: 'dudley-0' },
    ],
    beer: [{ kind: 'merchant' as const, merchant: merchantId as never, index: 0 }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

// T1 (final fix wave): чистота network — apply на замороженном state не мутирует его.
test('network: движок не мутирует входной state (deepFreeze)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = deepFreeze(withHand(s0, p, [c]));
  const action = { type: 'network' as const, card: c.id, links: ['birmingham--worcester'], coal: [], beer: [] };
  expect(() => apply(s, p, action)).not.toThrow();
});
