import { expect, test } from 'vitest';
import { CARDS, deckFor } from '../src/data/cards';
import { MERCHANT_TILES, merchantTilesFor, merchantsFor } from '../src/data/merchantTiles';
import { LOCATIONS } from '../src/data/board';

test('размер колоды по числу игроков', () => {
  expect(CARDS).toHaveLength(64);
  expect(deckFor(2)).toHaveLength(40);
  expect(deckFor(3)).toHaveLength(54);
  expect(deckFor(4)).toHaveLength(64);
});

test('карты локаций только для городов (не ферм)', () => {
  const towns = new Set(LOCATIONS.filter((l) => l.kind === 'town').map((l) => l.id));
  for (const c of CARDS) if (c.kind === 'location') expect(towns.has(c.location)).toBe(true);
});

test('торговцы: число жетонов = числу слотов участвующих торговцев', () => {
  for (const p of [2, 3, 4] as const)
    expect(merchantTilesFor(p)).toHaveLength(merchantsFor(p).reduce((s, m) => s + m.slots, 0));
  expect(MERCHANT_TILES).toHaveLength(9);
});

// D2 (final fix wave): точный мультисет по Жетоны-p1/p3/p5.png — см. комментарий
// в src/data/merchantTiles.ts. cotton×2, manufacturer×2, pottery×1, all-three×1,
// blank×3 суммарно; по числу игроков — накопительно (minPlayers <= p).
test('торговцы: точный состав жетонов сделок по числу игроков', () => {
  const key = (t: { accepts: readonly string[] }) => [...t.accepts].sort().join('+') || 'blank';
  const multiset = (tiles: { accepts: readonly string[] }[]) => {
    const m = new Map<string, number>();
    for (const t of tiles) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
    return Object.fromEntries([...m.entries()].sort());
  };
  expect(multiset(merchantTilesFor(2))).toEqual({
    blank: 2, cotton: 1, manufacturer: 1, 'cotton+manufacturer+pottery': 1,
  });
  expect(multiset(merchantTilesFor(3))).toEqual({
    blank: 3, cotton: 1, manufacturer: 1, pottery: 1, 'cotton+manufacturer+pottery': 1,
  });
  expect(multiset(merchantTilesFor(4))).toEqual({
    blank: 3, cotton: 2, manufacturer: 2, pottery: 1, 'cotton+manufacturer+pottery': 1,
  });
});

// RULES: assets/rendered/hints/Карты_подсказок-p2.png — справочная карта
// "КОЛИЧЕСТВО КАРТ" даёт точное число карт каждой локации/индустрии на 2/3/4
// игроков; deckFor(n) обязан включать карту при cardMinPlayers <= n.
test('хлопок/мануфактура — одна карта с двумя индустриями, только 3+ игроков', () => {
  const combined = CARDS.filter(
    (c) => c.kind === 'industry' && c.industries.length === 2,
  ) as Extract<(typeof CARDS)[number], { kind: 'industry' }>[];
  expect(combined).toHaveLength(8);
  for (const c of combined) {
    expect([...c.industries].sort()).toEqual(['cotton', 'manufacturer']);
    expect(c.minPlayers).toBeGreaterThanOrEqual(3);
  }
});

test('каждая из 20 городских локаций имеет хотя бы одну карту', () => {
  const townIds = LOCATIONS.filter((l) => l.kind === 'town').map((l) => l.id);
  const cardLocations = new Set(
    CARDS.filter((c) => c.kind === 'location').map((c) => c.location),
  );
  for (const id of townIds) expect(cardLocations.has(id)).toBe(true);
});

test('минимальное число игроков на карте — 2, 3 или 4', () => {
  for (const c of CARDS) expect([2, 3, 4]).toContain(c.minPlayers);
});
