import { expect, test } from 'vitest';
import { ironOptions, legalSales, validate } from '../src/index';
import type { GameState, MerchantSlotState, PlacedTile, Sale } from '../src/types';
import { card, game, withHand, withLink, withTile } from './helpers';

const tile = (industry: PlacedTile['industry'], owner: string, resources: number, level = 1): PlacedTile => ({
  owner,
  industry,
  level,
  flipped: false,
  resources,
});

function withMerchant(state: GameState, id: keyof GameState['merchants'], slots: MerchantSlotState[]): GameState {
  return { ...state, merchants: { ...state.merchants, [id]: slots } };
}

const cottonSlot = (beer: boolean): MerchantSlotState => ({ tile: { accepts: ['cotton'], minPlayers: 2 }, beer });

test('ironOptions: на старте — только рынок', () => {
  expect(ironOptions(game(2))).toEqual([{ kind: 'market' }]);
});

test('ironOptions: жетоны железа с кубами — первыми, рынок последним; пустые не включаются', () => {
  let s = game(2);
  const [p] = s.turnOrder as [string];
  s = withTile(s, 'dudley-1', tile('iron', p, 2));
  s = withTile(s, 'coalbrookdale-1', tile('iron', p, 0));
  expect(ironOptions(s)).toEqual([{ kind: 'tile', slot: 'dudley-1' }, { kind: 'market' }]);
});

test('legalSales: на старте продавать нечего', () => {
  const s = game(2);
  expect(legalSales(s, s.turnOrder[0]!, [])).toEqual([]);
});

/** Два хлопка игрока в Бирмингеме, связь с Оксфордом, одна бочка пива на всё. */
function twoCottons() {
  let s = game(2);
  const [p] = s.turnOrder as [string];
  s = withTile(s, 'birmingham-0', tile('cotton', p, 0));
  s = withTile(s, 'birmingham-1', tile('cotton', p, 0));
  s = withTile(s, 'stone-0', tile('brewery', p, 1));
  s = withLink(s, 'birmingham--oxford', p);
  s = withMerchant(s, 'oxford', [cottonSlot(false), cottonSlot(false)]);
  s = withHand(s, p, [card('industry', ['cotton'])]);
  return { s, p };
}

test('legalSales: без prior доступны оба жетона, и каждая продажа проходит validate', () => {
  const { s, p } = twoCottons();
  const sales = legalSales(s, p, []);
  expect(new Set(sales.map((x) => x.slot))).toEqual(new Set(['birmingham-0', 'birmingham-1']));
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  for (const sale of sales) {
    expect(validate(s, p, { type: 'sell', card: cardId, sales: [sale] }).ok).toBe(true);
  }
});

test('legalSales: после первой продажи второй жетон недоступен — единственная бочка уже потрачена', () => {
  const { s, p } = twoCottons();
  const first = legalSales(s, p, []).find((x) => x.slot === 'birmingham-0')!;
  expect(legalSales(s, p, [first])).toEqual([]);
});

test('legalSales: при двух бочках вторая продажа доступна, а уже проданный жетон — нет', () => {
  let { s, p } = twoCottons();
  s = withTile(s, 'stone-0', tile('brewery', p, 2));
  const first = legalSales(s, p, []).find((x) => x.slot === 'birmingham-0')!;
  const next = legalSales(s, p, [first]);
  expect(next.length).toBeGreaterThan(0);
  expect(next.every((x) => x.slot === 'birmingham-1')).toBe(true);
  const cardId = s.players.find((x) => x.id === p)!.hand[0]!.id;
  for (const sale of next) {
    expect(validate(s, p, { type: 'sell', card: cardId, sales: [first, sale] }).ok).toBe(true);
  }
});

test('legalSales: невалидный prior (чужой жетон) → пусто', () => {
  const { s, p } = twoCottons();
  const bogus: Sale = { slot: 'coventry-0', merchant: 'oxford', merchantIndex: 0, beer: [] };
  expect(legalSales(s, p, [bogus])).toEqual([]);
});

test('legalSales: не в свой ход → пусто', () => {
  const { s } = twoCottons();
  expect(legalSales(s, s.turnOrder[1]!, [])).toEqual([]);
});
