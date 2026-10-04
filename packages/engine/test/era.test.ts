import { expect, test } from 'vitest';
import { apply } from '../src/engine';
import { endEra, isEraOver } from '../src/era';
import { score } from '../src/index';
import { tileDef } from '../src/data/industries';
import type { PlacedTile } from '../src/types';
import { card, deepFreeze, game, patchPlayer, withHand, withLink, withTile } from './helpers';
import { MERCHANTS } from '../src/data/board';

const tile = (industry: PlacedTile['industry'], owner: string, level: number, flipped: boolean, resources = 0): PlacedTile => ({
  owner,
  industry,
  level,
  flipped,
  resources,
});

// ---------- isEraOver ----------

test('isEraOver: колода непуста — эпоха не закончена, даже если все руки пусты', () => {
  const s0 = game(2);
  const s = { ...s0, players: s0.players.map((p) => ({ ...p, hand: [] })) };
  expect(isEraOver(s)).toBe(false);
});

test('isEraOver: колода пуста, но есть непустая рука — эпоха не закончена', () => {
  const s0 = game(2);
  const s = { ...s0, deck: [] };
  expect(isEraOver(s)).toBe(false);
});

test('isEraOver: колода пуста и все руки пусты — эпоха закончена', () => {
  const s0 = game(2);
  const s = { ...s0, deck: [], players: s0.players.map((p) => ({ ...p, hand: [] })) };
  expect(isEraOver(s)).toBe(true);
});

// ---------- score() ----------

test('score: сортировка по ОП, затем по уровню дохода, затем по деньгам', () => {
  let s = game(3);
  const [a, b, c] = s.turnOrder as [string, string, string];
  s = patchPlayer(s, a, { vp: 10, incomePos: 10, money: 5 }); // income level 0
  s = patchPlayer(s, b, { vp: 10, incomePos: 20, money: 1 }); // income level 5
  s = patchPlayer(s, c, { vp: 20, incomePos: 0, money: 100 }); // income level -10
  const r = score(s);
  expect(r.map((x) => x.player)).toEqual([c, b, a]);
});

test('score: при равных ОП и доходе решают деньги', () => {
  let s = game(2);
  const [a, b] = s.turnOrder as [string, string];
  s = patchPlayer(s, a, { vp: 5, incomePos: 10, money: 3 });
  s = patchPlayer(s, b, { vp: 5, incomePos: 10, money: 30 });
  const r = score(s);
  expect(r.map((x) => x.player)).toEqual([b, a]);
});

// ---------- endEra: доход в последнем раунде эпохи ----------

test('endEra: доход начисляется в конце эпохи каналов (партия продолжается эпохой ж/д)', () => {
  let s = game(2);
  const [a] = s.turnOrder as [string, string];
  s = patchPlayer(s, a, { incomePos: 20 }); // incomeLevel(20) = 5
  s = { ...s, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };

  const { state } = endEra(s);
  expect(state.players.find((p) => p.id === a)!.money).toBe(17 + 5);
});

test('endEra: доход НЕ начисляется в конце эпохи ж/д (последний раунд игры)', () => {
  let s = game(2);
  const [a] = s.turnOrder as [string, string];
  s = patchPlayer(s, a, { incomePos: 20 });
  s = { ...s, era: 'rail' as const, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };

  const { state } = endEra(s);
  expect(state.players.find((p) => p.id === a)!.money).toBe(17);
});

// ---------- endEra: конец эпохи каналов ----------

test('endEra (конец эпохи каналов): очки за связи и перевёрнутые жетоны, снятие жетонов уровня 1, переход в эпоху ж/д', () => {
  let s = game(2);
  const [a, b] = s.turnOrder as [string, string];

  // Жетон a уровня 1, перевёрнутый — должен быть снят с поля в коробку, но
  // уже принёс ОП (за жетон и за связь, т.к. birmingham — конец связи a).
  s = withTile(s, 'birmingham-0', tile('cotton', a, 1, true));
  // Жетон a уровня 2, НЕ перевёрнутый — остаётся на поле, ОП не даёт.
  s = withTile(s, 'dudley-1', tile('iron', a, 2, false, 4));
  s = withLink(s, 'birmingham--oxford', a);

  s = patchPlayer(s, a, { spentThisRound: 5 });
  s = patchPlayer(s, b, { spentThisRound: 2 });

  // Опустошим 1 из 2 бочек Оксфорда — endEra должен вернуть её на место.
  const oxfordSlots = s.merchants.oxford!;
  s = {
    ...s,
    merchants: { ...s.merchants, oxford: oxfordSlots.map((slot, i) => (i === 0 ? { ...slot, beer: false } : slot)) },
  };

  s = { ...s, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };

  const { state, events } = endEra(s);

  // ОП: связь birmingham--oxford = linkVp(cotton lvl1 в birmingham, =1) +
  // linkVp(oxford, =2) = 3; плюс ОП перевёрнутого cotton lvl1 = 5. Итого 8.
  const expectedVp = tileDef('cotton', 1).linkVp + 2 + tileDef('cotton', 1).vp;
  expect(state.players.find((p) => p.id === a)!.vp).toBe(expectedVp);
  expect(state.players.find((p) => p.id === b)!.vp).toBe(0);

  const eraEndEvent = events.find((e) => e.type === 'era-end');
  expect(eraEndEvent).toMatchObject({ type: 'era-end', era: 'canal', vp: { [a]: expectedVp, [b]: 0 } });

  // Жетон уровня 1 снят с поля, жетон уровня 2+ остаётся.
  expect(state.tiles['birmingham-0']).toBeUndefined();
  expect(state.tiles['dudley-1']).toBeDefined();

  // Все связи сняты.
  expect(Object.keys(state.links)).toHaveLength(0);

  // Запас пива у торговцев обновлён (все непустые жетоны сделок с бочкой).
  for (const slots of Object.values(state.merchants)) {
    for (const slot of slots!) {
      expect(slot.beer).toBe(slot.tile.accepts.length > 0);
    }
  }

  // Новая колода: у каждого игрока 8 карт, id уникальны.
  expect(state.players.every((p) => p.hand.length === 8)).toBe(true);
  const allIds = [...state.deck, ...state.players.flatMap((p) => p.hand)].map((c) => c.id);
  expect(new Set(allIds).size).toBe(allIds.length);

  // Переход в эпоху ж/д.
  expect(state.era).toBe('rail');
  expect(state.round).toBe(1);
  expect(state.actionsLeft).toBe(2);
  expect(state.players.every((p) => p.spentThisRound === 0)).toBe(true);
  // Новый порядок хода — по потраченным деньгам (b потратил меньше, ходит первым).
  expect(state.turnOrder).toEqual([b, a]);
  expect(state.turnOrder[state.turnIndex]).toBe(b);

  // R5 (final fix wave): конец эпохи каналов тоже пересчитывает turnOrder
  // (см. выше) — это должно быть отражено событием round-end, как и в
  // обычном endRound (turn.ts), а не только itog-событием era-end.
  const roundEndEvent = events.find((e) => e.type === 'round-end');
  expect(roundEndEvent).toMatchObject({ type: 'round-end', era: 'canal', turnOrder: [b, a] });
});

// D3 (final fix wave): kidderminster--worcester.also=['farm-kidderminster']
// (RULES p.9) должен приносить linkVp фермы владельцу этой связи, хотя
// отдельного жетона для фермы нет.
test('endEra: linkVp связи kidderminster--worcester учитывает also-ферму farm-kidderminster', () => {
  let s = game(2);
  const [a] = s.turnOrder as [string, string];
  s = withTile(s, 'farm-kidderminster-0', tile('brewery', a, 1, true));
  s = withLink(s, 'kidderminster--worcester', a);
  s = { ...s, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };

  const { events } = endEra(s);
  const eraEnd = events.find((e) => e.type === 'era-end') as Extract<(typeof events)[number], { type: 'era-end' }>;
  // linkVp = endpointLinkVp(worcester)=0 + endpointLinkVp(kidderminster)=0 + также ферма.
  expect(eraEnd.vp[a]).toBe(tileDef('brewery', 1).linkVp + tileDef('brewery', 1).vp);
});

// R2 (final fix wave), RULES p.7 "Получите очки за каналы или железные
// дороги": "Каждый ваш жетон сообщения приносит 1 ОП за каждый символ в
// локациях, к которым он примыкает" — символ торговца напечатан на клетке
// локации независимо от того, участвует ли этот торговец при данном числе
// игроков (см. R2 в graph.test.ts). linkVp торговца должен начисляться,
// даже если nottingham не участвует в 2p (state.merchants.nottingham нет).
test('endEra: linkVp торговца начисляется, даже если он не участвует при этом числе игроков', () => {
  let s = game(2);
  const [a] = s.turnOrder as [string, string];
  expect(s.merchants.nottingham).toBeUndefined();
  s = withLink(s, 'derby--nottingham', a);
  s = { ...s, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };

  const { events } = endEra(s);
  const eraEnd = events.find((e) => e.type === 'era-end') as Extract<(typeof events)[number], { type: 'era-end' }>;
  const nottingham = MERCHANTS.find((m) => m.id === 'nottingham')!;
  expect(eraEnd.vp[a]).toBe(nottingham.linkVp);
});

// ---------- endEra: конец эпохи ж/д = конец игры ----------

test('endEra (конец эпохи ж/д): конец игры — phase=finished, game-end с ranking по score()', () => {
  let s = game(2);
  const [a, b] = s.turnOrder as [string, string];
  s = { ...s, era: 'rail' as const, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };
  s = patchPlayer(s, a, { vp: 50 });
  s = patchPlayer(s, b, { vp: 10 });

  const { state, events } = endEra(s);
  expect(state.phase).toBe('finished');

  const gameEndEvent = events.find((e) => e.type === 'game-end');
  expect(gameEndEvent).toBeDefined();
  if (gameEndEvent?.type === 'game-end') {
    expect(gameEndEvent.ranking).toEqual(score(state).map((r) => r.player));
    expect(gameEndEvent.ranking[0]).toBe(a);
  }
});

// ---------- интеграционный тест: раунды продолжаются без добора ----------

test('раунды в эпохе ж/д продолжаются без добора карт, пока не опустеют руки, даже если колода уже пуста', () => {
  let s = game(2);
  const [a, b] = s.turnOrder as [string, string];
  const hand4 = () => [card('industry', ['coal']), card('industry', ['coal']), card('industry', ['coal']), card('industry', ['coal'])];
  s = withHand(s, a, hand4());
  s = withHand(s, b, hand4());
  s = { ...s, era: 'rail' as const, deck: [], round: 1, actionsLeft: 2, turnIndex: 0 };
  expect(isEraOver(s)).toBe(false);

  let cur = s;
  for (let i = 0; i < 4; i++) {
    const player = cur.turnOrder[cur.turnIndex]!;
    const cardId = cur.players.find((p) => p.id === player)!.hand[0]!.id;
    cur = apply(cur, player, { type: 'pass', card: cardId }).state;
  }
  // После первых 4 действий (по 2 на игрока) руки ещё не пусты (было 4
  // карты у каждого) — раунд сменился на 2-й, несмотря на пустую колоду.
  expect(cur.phase).toBe('playing');
  expect(cur.round).toBe(2);
  expect(cur.deck).toHaveLength(0);

  for (let i = 0; i < 4; i++) {
    const player = cur.turnOrder[cur.turnIndex]!;
    const cardId = cur.players.find((p) => p.id === player)!.hand[0]!.id;
    cur = apply(cur, player, { type: 'pass', card: cardId }).state;
  }
  // Теперь руки опустели — эпоха (и партия, т.к. это уже ж/д) закончена.
  expect(cur.phase).toBe('finished');
});

test('endEra: движок не мутирует входной state (deepFreeze)', () => {
  let s = game(2);
  const [a] = s.turnOrder as [string, string];
  s = withTile(s, 'birmingham-0', tile('cotton', a, 1, true));
  s = withLink(s, 'birmingham--oxford', a);
  s = { ...s, deck: [], players: s.players.map((p) => ({ ...p, hand: [] })) };
  s = deepFreeze(s);
  expect(() => endEra(s)).not.toThrow();
});
