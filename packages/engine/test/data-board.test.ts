import { expect, test } from 'vitest';
import { LOCATIONS, MERCHANTS, LINKS, SLOTS, linkId } from '../src/data/board';

const nodes = new Set<string>([...LOCATIONS.map((l) => l.id), ...MERCHANTS.map((m) => m.id)]);

test('20 городов + 2 фермы, 5 торговцев', () => {
  expect(LOCATIONS.filter((l) => l.kind === 'town')).toHaveLength(20);
  expect(LOCATIONS.filter((l) => l.kind === 'farm')).toHaveLength(2);
  expect(MERCHANTS).toHaveLength(5);
});

test('ровно 40 связей (ruling контролёра 2026-09-28)', () => {
  expect(LINKS).toHaveLength(40);
});

test('связи ссылаются на существующие узлы, без дублей, хотя бы один тип', () => {
  const ids = new Set<string>();
  for (const l of LINKS) {
    expect(nodes.has(l.a) && nodes.has(l.b)).toBe(true);
    expect(l.id).toBe(linkId(l.a, l.b));
    expect(ids.has(l.id)).toBe(false);
    ids.add(l.id);
    expect(l.canal || l.rail).toBe(true);
  }
});

test('граф связен (по всем связям)', () => {
  const adj = new Map<string, string[]>();
  for (const l of LINKS) {
    adj.set(l.a, [...(adj.get(l.a) ?? []), l.b]);
    adj.set(l.b, [...(adj.get(l.b) ?? []), l.a]);
  }
  const seen = new Set(['birmingham']);
  const q = ['birmingham'];
  while (q.length) for (const n of adj.get(q.pop()!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  expect(seen.size).toBe(nodes.size);
});

test('Бирмингем: слоты закреплены точно (review fix round 1)', () => {
  const b = LOCATIONS.find((l) => l.id === 'birmingham')!;
  expect(b.slots.map((s) => s.industries)).toEqual([
    ['cotton', 'manufacturer'],
    ['manufacturer'],
    ['iron'],
    ['manufacturer'],
  ]);
});

test('Ковентри: слоты — множества индустрий совпадают (порядок внутри слота не важен)', () => {
  const c = LOCATIONS.find((l) => l.id === 'coventry')!;
  const actual = c.slots.map((s) => [...s.industries].sort());
  const expected = [
    ['manufacturer', 'coal'],
    ['pottery'],
    ['manufacturer', 'iron'],
  ].map((s) => [...s].sort());
  expect(actual).toEqual(expected);
});

test('слоты: id по шаблону, фермы — только brewery', () => {
  for (const loc of LOCATIONS) loc.slots.forEach((s, i) => {
    expect(s.id).toBe(`${loc.id}-${i}`);
    expect(SLOTS[s.id]).toBe(s);
    expect(s.industries.length).toBeGreaterThan(0);
    if (loc.kind === 'farm') expect(s.industries).toEqual(['brewery']);
  });
  expect(LOCATIONS.find((l) => l.id === 'birmingham')!.slots).toHaveLength(4);
});
