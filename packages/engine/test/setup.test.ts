import { expect, test } from 'vitest';
import { createGame } from '../src/setup';
import { viewFor } from '../src/view';
import { deepFreeze } from './helpers';

test('старт на 3 игрока', () => {
  const s = createGame(['a', 'b', 'c'], 1);
  expect(s.players.map((p) => [p.money, p.incomePos, p.hand.length])).toEqual([
    [17, 10, 8],
    [17, 10, 8],
    [17, 10, 8],
  ]);
  expect(s.era).toBe('canal');
  expect(s.round).toBe(1);
  expect(s.actionsLeft).toBe(1);
  expect(s.coalMarket).toBe(13);
  expect(s.ironMarket).toBe(8);
  expect(s.wildLocations).toHaveLength(4);
  expect(s.wildIndustries).toHaveLength(4);
  // RULES p.5 шаг 9: каждый игрок дополнительно берёт 1 карту в личную
  // стопку сброса (помимо руки из 8 карт). В нашей модели discard общий на
  // всех игроков, поэтому эти карты просто перемещаются из deck в discard —
  // сумма deck.length + discard.length не меняется относительно исходной
  // формулы "всего карт для N игроков минус 8 карт на руки каждому".
  expect(s.deck.length + s.discard.length).toBe(54 - 24);
  expect(Object.keys(s.merchants).sort()).toEqual(['gloucester', 'oxford', 'shrewsbury', 'warrington']);
});

test('уникальные id карт', () => {
  const s = createGame(['a', 'b', 'c', 'd'], 5);
  const ids = [
    ...s.deck,
    ...s.discard,
    ...s.players.flatMap((p) => p.hand),
    ...s.wildLocations,
    ...s.wildIndustries,
  ].map((c) => c.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('детерминированность', () => expect(createGame(['a', 'b'], 9)).toEqual(createGame(['a', 'b'], 9)));

// R4 (final fix wave): createGame — конструктор, а не validate(); недопустимый
// вход кидает Error с русским сообщением (не { ok:false, reason }).
test.each([
  ['0 игроков', []],
  ['1 игрок', ['a']],
  ['5 игроков', ['a', 'b', 'c', 'd', 'e']],
] as const)('createGame кидает Error на число игроков вне 2..4: %s', (_name, ids) => {
  expect(() => createGame([...ids], 1)).toThrow(/2.{0,3}4|игрок/i);
});

test('createGame кидает Error на дублирующиеся id игроков', () => {
  expect(() => createGame(['a', 'b', 'a'], 1)).toThrow(/дубл|повтор/i);
});

test('viewFor скрывает чужие руки и колоду', () => {
  const s = deepFreeze(createGame(['a', 'b'], 3));
  const v = viewFor(s, 'a');
  expect(v.players[0]!.hand).toHaveLength(8);
  expect(v.players[1]!.hand).toBeNull();
  expect(v.players[1]!.handCount).toBe(8);
  expect('deck' in v).toBe(false);
  expect('rng' in v).toBe(false);
  expect(v.deckCount).toBe(s.deck.length);
});

// R6 (final fix wave), RULES p.5 шаг 9 / p.7 "Напоминание": n карт, положенных
// лицом вниз при подготовке (по 1 на игрока), — скрытая информация, не
// зависящая от `me`. hiddenDiscardCount фиксирует их число на старте;
// viewFor обязан вырезать ровно столько первых карт discard у ЛЮБОГО me.
test('R6: viewFor скрывает n=players.length карт setup-сброса (face-down) ото всех, не только чужие', () => {
  const s = createGame(['a', 'b', 'c'], 3);
  expect(s.hiddenDiscardCount).toBe(3);
  expect(s.discard).toHaveLength(3);
  for (const me of ['a', 'b', 'c']) {
    const v = viewFor(s, me);
    expect(v.discard).toEqual([]);
    expect('hiddenDiscardCount' in v).toBe(false);
  }
});

test('R6: после обычного (видимого) сброса viewFor показывает только видимые карты, не face-down', () => {
  let s = createGame(['a', 'b'], 3);
  expect(s.hiddenDiscardCount).toBe(2);
  const visibleCard = s.players[0]!.hand[0]!;
  s = { ...s, discard: [...s.discard, visibleCard] };
  const v = viewFor(s, 'a');
  expect(v.discard).toEqual([visibleCard]);
});
