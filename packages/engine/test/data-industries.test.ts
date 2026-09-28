import { describe, expect, test } from 'vitest';
import { TILES, tileDef, initialMatStack } from '../src/data/industries';
import { incomeLevel, maxPosForLevel, COAL_PRICES, IRON_PRICES, coalBuyCost, coalSellIncome, ironBuyCost } from '../src/data/tracks';
describe('жетоны', () => {
  test('уровни строго по возрастанию и count > 0', () => {
    for (const list of Object.values(TILES)) list.forEach((t, i) => {
      expect(t.count).toBeGreaterThan(0); if (i) expect(t.level).toBe(list[i - 1]!.level + 1);
    });
  });
  test('количество жетонов', () => {
    const n = (i: keyof typeof TILES) => TILES[i].reduce((s, t) => s + t.count, 0);
    expect([n('cotton'), n('coal'), n('iron'), n('brewery'), n('manufacturer'), n('pottery')])
      .toEqual([11, 7, 4, 7, 11, 5]);
  });
  test('ур. 1 только каналы', () => { for (const l of Object.values(TILES)) expect(l[0]!.eras).toEqual(['canal']); });
  test('пивоварня: 1 бочка в каналы, 2 в ж/д', () => {
    for (const t of TILES.brewery) { expect(t.produces).toBe(1); expect(t.producesRail).toBe(2); }
  });
  test('initialMatStack', () => expect(initialMatStack('coal')).toEqual([1, 2, 2, 3, 3, 4, 4]));
  test('tileDef', () => expect(tileDef('iron', 1).industry).toBe('iron'));
  // RULES p.10: тёмный (не бирюзовый) значок под стоимостью жетона запрещает
  // строительство в эпоху каналов — эти два жетона доступны только в ж/д.
  test('керамика ур.5 и пивоварня ур.4 — только эпоха ж/д', () => {
    expect(tileDef('pottery', 5).eras).toEqual(['rail']);
    expect(tileDef('brewery', 4).eras).toEqual(['rail']);
  });
});
describe('шкала дохода', () => {
  test.each([[0, -10], [10, 0], [11, 1], [12, 1], [13, 2], [30, 10], [31, 11], [33, 11], [60, 20], [61, 21], [64, 21], [96, 29], [97, 30], [99, 30]])(
    'pos %i → level %i', (p, l) => expect(incomeLevel(p)).toBe(l));
  test('maxPosForLevel', () => { expect(maxPosForLevel(0)).toBe(10); expect(maxPosForLevel(1)).toBe(12); expect(maxPosForLevel(-10)).toBe(0); });
  // Review fix round 1: закрытая форма вместо перебора с жёстким потолком 200
  // (который давал 200 для уровня 30 вместо настоящих 99 — трек кончается на 99).
  test.each([[10, 30], [11, 33], [20, 60], [21, 64], [29, 96], [30, 99]])(
    'maxPosForLevel(%i) === %i', (l, p) => expect(maxPosForLevel(l)).toBe(p));
  test('maxPosForLevel — обратная функция к incomeLevel для всех уровней -10..30', () => {
    for (let l = -10; l <= 30; l++) expect(incomeLevel(maxPosForLevel(l))).toBe(l);
  });
});
describe('рынки', () => {
  test('цены', () => {
    expect(COAL_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
    expect(IRON_PRICES).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  // market = число кубов; кубы занимают самые ДОРОГИЕ ячейки; покупается самый дешёвый из имеющихся
  test('покупка угля', () => {
    expect(coalBuyCost(13, 2)).toBe(1 + 2);
    expect(coalBuyCost(1, 2)).toBe(7 + 8);   // последний куб £7, дальше из запаса £8
    expect(coalBuyCost(0, 3)).toBe(24);
  });
  test('продажа угля в рынок: сначала самая дорогая свободная ячейка', () => {
    expect(coalSellIncome(13, 3)).toEqual({ sold: 1, money: 1 });
    expect(coalSellIncome(14, 2)).toEqual({ sold: 0, money: 0 });
    expect(coalSellIncome(10, 2)).toEqual({ sold: 2, money: 4 });
  });
  test('железо при пустом рынке £6', () => expect(ironBuyCost(0, 2)).toBe(12));
});
