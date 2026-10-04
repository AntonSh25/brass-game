import { expect, test } from 'vitest';
import { game, withLink, withTile, deepFreeze } from './helpers';
import { validateIron, consumeCoal, consumeIron, beerOptions, consumeBeer } from '../src/resources';
import { coalBuyCost, ironBuyCost } from '../src/data/tracks';
import type { GameState, MerchantId, PlacedTile } from '../src/types';

const tile = (industry: PlacedTile['industry'], owner: string, resources: number, level = 1): PlacedTile => ({
  owner,
  industry,
  level,
  flipped: false,
  resources,
});

function withMerchantBeer(state: GameState, merchant: MerchantId, index: number, beer: boolean): GameState {
  const slots = state.merchants[merchant]!;
  return {
    ...state,
    merchants: {
      ...state.merchants,
      [merchant]: slots.map((s, i) => (i === index ? { ...s, beer } : s)),
    },
  };
}

test('покупка угля при пустом рынке — по цене пустого рынка, рынок остаётся пустым (Review Focus 3)', () => {
  const s = { ...game(2), coalMarket: 0 };
  const r = consumeCoal(s, [{ kind: 'market' }, { kind: 'market' }]);
  expect(r.cost).toBe(16);
  expect(r.state.coalMarket).toBe(0);
});

test('покупка железа при пустом рынке — по цене пустого рынка', () => {
  const s = { ...game(2), ironMarket: 0 };
  const r = consumeIron(s, [{ kind: 'market' }, { kind: 'market' }]);
  expect(r.cost).toBe(12);
  expect(r.state.ironMarket).toBe(0);
});

test('рынок угля уменьшается только на реально доступные кубы, дальше — по цене пустого рынка', () => {
  const s = { ...game(2), coalMarket: 1 };
  const expected = coalBuyCost(1, 1) + coalBuyCost(0, 1);
  const r = consumeCoal(s, [{ kind: 'market' }, { kind: 'market' }]);
  expect(r.cost).toBe(expected);
  expect(r.state.coalMarket).toBe(0);
});

test('железо: рынок доступен только когда на поле железа не осталось (связь не нужна)', () => {
  let s = game(2);
  s = withTile(s, 'birmingham-2', tile('iron', 'p0', 1));
  expect(validateIron(s, [{ kind: 'tile', slot: 'birmingham-2' }], 1).ok).toBe(true);
  expect(validateIron(s, [{ kind: 'tile', slot: 'birmingham-2' }, { kind: 'market' }], 2).ok).toBe(true);
  expect(validateIron(s, [{ kind: 'market' }, { kind: 'tile', slot: 'birmingham-2' }], 2).ok).toBe(false);
});

test('опустевший железный завод переворачивается и даёт доход, без связи', () => {
  let s = game(2);
  s = withTile(s, 'birmingham-2', tile('iron', 'p1', 1));
  const r = consumeIron(s, [{ kind: 'tile', slot: 'birmingham-2' }]);
  expect(r.state.tiles['birmingham-2']!.flipped).toBe(true);
  expect(r.state.players[1]!.incomePos).toBeGreaterThan(10);
  expect(r.cost).toBe(0);
});

test('beerOptions: своя пивоварня вне связи видна, чужая вне связи — нет', () => {
  let s = game(2);
  s = withTile(s, 'stone-0', tile('brewery', 'p0', 1));
  s = withTile(s, 'uttoxeter-0', tile('brewery', 'p1', 1));
  const opts = beerOptions(s, 'p0', ['birmingham']);
  expect(opts).toContain('stone-0');
  expect(opts).not.toContain('uttoxeter-0');
});

test('beerOptions: чужая пивоварня видна, если связана с at', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p1');
  s = withTile(s, 'walsall-1', tile('brewery', 'p1', 1));
  const opts = beerOptions(s, 'p0', ['birmingham']);
  expect(opts).toContain('walsall-1');
});

test('beerOptions: пустая пивоварня (0 бочек) не предлагается', () => {
  let s = game(2);
  s = withTile(s, 'stone-0', tile('brewery', 'p0', 0));
  expect(beerOptions(s, 'p0', ['birmingham'])).not.toContain('stone-0');
});

test('consumeBeer: жетон-источник тратит бочку и переворачивается при опустошении', () => {
  let s = game(2);
  s = withTile(s, 'stone-0', tile('brewery', 'p0', 1));
  const r = consumeBeer(s, [{ kind: 'tile', slot: 'stone-0' }]);
  expect(r.state.tiles['stone-0']!.resources).toBe(0);
  expect(r.state.tiles['stone-0']!.flipped).toBe(true);
});

test('consumeBeer: источник-торговец гасит бочку у указанного слота', () => {
  let s = game(2);
  s = withMerchantBeer(s, 'shrewsbury', 0, true);
  const r = consumeBeer(s, [{ kind: 'merchant', merchant: 'shrewsbury', index: 0 }]);
  expect(r.state.merchants.shrewsbury![0]!.beer).toBe(false);
});

test('движок не мутирует входной state (deepFreeze)', () => {
  let s = game(2);
  s = withTile(s, 'walsall-0', tile('coal', 'p0', 1));
  s = withTile(s, 'birmingham-2', tile('iron', 'p0', 1));
  s = withTile(s, 'stone-0', tile('brewery', 'p0', 1));
  s = deepFreeze(s);
  expect(() => consumeCoal(s, [{ kind: 'tile', slot: 'walsall-0' }])).not.toThrow();
  expect(() => consumeIron(s, [{ kind: 'tile', slot: 'birmingham-2' }])).not.toThrow();
  expect(() => consumeBeer(s, [{ kind: 'tile', slot: 'stone-0' }])).not.toThrow();
});
