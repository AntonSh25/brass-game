import { expect, test } from 'vitest';
import { game, withLink, withTile } from './helpers';
import { playerNetwork, coalOptions, connectedToAnyMerchant, connected, distances, isInNetwork } from '../src/graph';
import { validateCoal, validateIron, consumeCoal } from '../src/resources';

const coalTile = (owner: string, resources: number) => ({
  owner,
  industry: 'coal' as const,
  level: 1,
  flipped: false,
  resources,
});

test('сеть = жетоны + концы связей', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p0');
  expect([...playerNetwork(s, 'p0')].sort()).toEqual(['birmingham', 'walsall']);
  expect(playerNetwork(s, 'p1').size).toBe(0);
});

test('isInNetwork отражает playerNetwork', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p0');
  expect(isInNetwork(s, 'p0', 'birmingham')).toBe(true);
  expect(isInNetwork(s, 'p0', 'walsall')).toBe(true);
  expect(isInNetwork(s, 'p0', 'cannock')).toBe(false);
});

test('connected/distances идут по построенным связям любых игроков', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p1');
  s = withLink(s, 'cannock--walsall', 'p1');
  expect(connected(s, 'birmingham', 'cannock')).toBe(true);
  expect(connected(s, 'birmingham', 'birmingham')).toBe(true);
  expect(connected(s, 'birmingham', 'nottingham')).toBe(false);
  const d = distances(s, ['birmingham']);
  expect(d.get('birmingham')).toBe(0);
  expect(d.get('walsall')).toBe(1);
  expect(d.get('cannock')).toBe(2);
  expect(d.has('nottingham')).toBe(false);
});

test('ближайшая шахта — по числу связей, дальше — по порядку', () => {
  let s = game(2);
  s = withLink(s, 'birmingham--walsall', 'p1');
  s = withLink(s, 'cannock--walsall', 'p1');
  s = withTile(s, 'walsall-0', coalTile('p1', 2));
  s = withTile(s, 'cannock-0', coalTile('p1', 2));
  expect(coalOptions(s, ['birmingham'])).toEqual({ closest: ['walsall-0'], distance: 1 });
  expect(validateCoal(s, ['birmingham'], [{ kind: 'tile', slot: 'cannock-0' }], 1).ok).toBe(false);
  expect(validateCoal(s, ['birmingham'], [{ kind: 'tile', slot: 'walsall-0' }], 1).ok).toBe(true);
  const three = [
    { kind: 'tile', slot: 'walsall-0' },
    { kind: 'tile', slot: 'walsall-0' },
    { kind: 'tile', slot: 'cannock-0' },
  ] as const;
  expect(validateCoal(s, ['birmingham'], [...three], 3).ok).toBe(true);
});

test('уголь с рынка только при связи с торговцем', () => {
  const s = game(2);
  expect(connectedToAnyMerchant(s, ['birmingham'])).toBe(false);
  expect(validateCoal(s, ['birmingham'], [{ kind: 'market' }], 1).ok).toBe(false);
});

// R2 (final fix wave), RULES p.8 "Соединённые локации"/"Потребление угля":
// клетка коммерсанта считается местом связи "на всех локациях с клетками
// коммерсантов (Уоррингтон, Шрусбери, Ноттингем, Глостер и Оксфорд)" — даже
// если этот торговец не участвует в партии текущего числа игроков (в 2p
// nottingham/warrington не заведены в state.merchants).
test('R2: connectedToAnyMerchant считает ВСЕ 5 локаций торговцев, даже не участвующих при этом числе игроков', () => {
  let s = game(2); // nottingham/warrington не участвуют в 2p
  expect(s.merchants.nottingham).toBeUndefined();
  s = withLink(s, 'derby--nottingham', 'p0');
  expect(connectedToAnyMerchant(s, ['derby'])).toBe(true);
  expect(validateCoal(s, ['derby'], [{ kind: 'market' }], 1).ok).toBe(true);
});

test('железо с рынка при пустом поле — без связи', () => {
  expect(validateIron(game(2), [{ kind: 'market' }], 1).ok).toBe(true);
});

// D3 (final fix wave): kidderminster--worcester.also = ['farm-kidderminster']
// (RULES p.9) — построенная связь подключает ферму без отдельного жетона.
test('D3: связь kidderminster--worcester также подключает farm-kidderminster (also)', () => {
  let s = game(2);
  s = withLink(s, 'kidderminster--worcester', 'p0');
  expect([...playerNetwork(s, 'p0')].sort()).toEqual(['farm-kidderminster', 'kidderminster', 'worcester']);
  expect(isInNetwork(s, 'p0', 'farm-kidderminster')).toBe(true);
  expect(connected(s, 'birmingham', 'farm-kidderminster')).toBe(false);
  expect(connected(s, 'worcester', 'farm-kidderminster')).toBe(true);
  expect(connected(s, 'kidderminster', 'farm-kidderminster')).toBe(true);
});

test('опустевшая шахта переворачивается и даёт доход', () => {
  let s = game(2);
  s = withTile(s, 'walsall-0', coalTile('p0', 1));
  const r = consumeCoal(s, [{ kind: 'tile', slot: 'walsall-0' }]);
  expect(r.state.tiles['walsall-0']!.flipped).toBe(true);
  expect(r.state.players[0]!.incomePos).toBeGreaterThan(10);
  expect(r.cost).toBe(0);
});
