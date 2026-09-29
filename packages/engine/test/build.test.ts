import { expect, test } from 'vitest';
import { apply, validate } from '../src/engine';
import { ironBuyCost } from '../src/data/tracks';
import type { GameState } from '../src/types';
import { card, game, patchPlayer, withHand, withLink, withTile } from './helpers';

// ---------- 1. карта локации ----------

test('build: карта локации — можно строить в её городе вне сети, в другом городе нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('location', 'birmingham');
  const s = withHand(s0, p, [c]);
  const ok = { type: 'build' as const, card: c.id, slot: 'birmingham-0', industry: 'cotton' as const, coal: [], iron: [] };
  expect(validate(s, p, ok)).toMatchObject({ ok: true });

  const c2 = card('location', 'birmingham');
  const s2 = withHand(s0, p, [c2]);
  const bad = { type: 'build' as const, card: c2.id, slot: 'dudley-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s2, p, bad)).toMatchObject({ ok: false });
});

// ---------- 2. карта отрасли: сеть ----------

test('build: карта отрасли ["coal"], пустая сеть игрока — можно в любом слоте с coal', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'dudley-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});

test('build: карта отрасли ["coal"], непустая сеть игрока — только в playerNetwork', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  // у игрока есть связь cannock--stafford (без построенных жетонов) — сеть = {cannock, stafford}
  s0 = withLink(s0, 'cannock--stafford', p);

  const cGood = card('industry', ['coal']);
  const sGood = withHand(s0, p, [cGood]);
  const inNetwork = {
    type: 'build' as const,
    card: cGood.id,
    slot: 'cannock-1',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sGood, p, inNetwork)).toMatchObject({ ok: true });

  const cBad = card('industry', ['coal']);
  const sBad = withHand(s0, p, [cBad]);
  const outOfNetwork = {
    type: 'build' as const,
    card: cBad.id,
    slot: 'dudley-0',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sBad, p, outOfNetwork)).toMatchObject({ ok: false });
});

// ---------- 3. не та отрасль / джокеры ----------

test('build: карта отрасли не подходит для выбранной отрасли', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'dudley-0', industry: 'cotton' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('build: джокер-локация — можно строить в любом городе', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('wild-location');
  const s = withHand(s0, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'birmingham-0', industry: 'cotton' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});

test('build: джокер-локацию нельзя разыграть для фермерской пивоварни', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('wild-location');
  const s = withHand(s0, p, [c]);
  const action = {
    type: 'build' as const,
    card: c.id,
    slot: 'farm-cannock-0',
    industry: 'brewery' as const,
    coal: [],
    iron: [{ kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('build: джокер-отрасль — любая отрасль, но только в своей сети', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  // связь без построенных жетонов — сеть = {cannock, stafford}
  s0 = withLink(s0, 'cannock--stafford', p);

  const cGood = card('wild-industry');
  const sGood = withHand(s0, p, [cGood]);
  const inNetwork = {
    type: 'build' as const,
    card: cGood.id,
    slot: 'cannock-1',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sGood, p, inNetwork)).toMatchObject({ ok: true });

  const cBad = card('wild-industry');
  const sBad = withHand(s0, p, [cBad]);
  const outOfNetwork = {
    type: 'build' as const,
    card: cBad.id,
    slot: 'dudley-0',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sBad, p, outOfNetwork)).toMatchObject({ ok: false });
});

// ---------- 4. каналы: не более 1 своего жетона в локации ----------

test('build: в эпоху каналов второй свой жетон в той же локации нельзя, в ж/д — можно', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c1 = card('industry', ['coal']);
  const s1 = withHand(s0, p, [c1]);
  const r1 = apply(s1, p, {
    type: 'build',
    card: c1.id,
    slot: 'cannock-1',
    industry: 'coal',
    coal: [],
    iron: [],
  });

  // первое действие в раунде 1 эпохи каналов — единственное (actionsLeft=1),
  // после apply() ход уходит другому игроку; возвращаем ход `p` вручную,
  // чтобы дальше проверять только правило "1 жетон в локации в эпоху каналов".
  const backToP = (s: typeof r1.state) => ({ ...s, turnIndex: s.turnOrder.indexOf(p), actionsLeft: 2 });

  // canal: второй жетон (в единственном свободном слоте cannock-0) нельзя
  const c2 = card('industry', ['coal']);
  const sCanal = withHand(backToP(r1.state), p, [c2]);
  const secondCanal = {
    type: 'build' as const,
    card: c2.id,
    slot: 'cannock-0',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sCanal, p, secondCanal)).toMatchObject({ ok: false });

  // rail: тот же второй жетон — можно
  const c3 = card('industry', ['coal']);
  const sRail = withHand(backToP({ ...r1.state, era: 'rail' as const }), p, [c3]);
  const secondRail = {
    type: 'build' as const,
    card: c3.id,
    slot: 'cannock-0',
    industry: 'coal' as const,
    coal: [],
    iron: [],
  };
  expect(validate(sRail, p, secondRail)).toMatchObject({ ok: true });
});

// ---------- 5. только nextTileLevel; eras ----------

test('build: жетон без текущей эпохи в eras — нельзя (coal level 1 только canal)', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand({ ...s0, era: 'rail' as const }, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'dudley-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({
    ok: false,
    reason: 'Этот жетон нельзя строить в эту эпоху — модернизируйте его',
  });
});

// ---------- 6. слот не подходит / слот занят ----------

test('build: слот не поддерживает выбранную отрасль — нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  // birmingham-2 — только iron
  const action = { type: 'build' as const, card: c.id, slot: 'birmingham-2', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

test('build: занятый слот — нельзя (надстройка — Task 10)', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'dudley-0', { owner: 'p1', industry: 'coal', level: 1, flipped: false, resources: 0 });
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'dudley-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: false });
});

// ---------- 7. денег не хватает (включая рынок) ----------

test('build: денег не хватает, включая покупку ресурсов с рынка', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = patchPlayer(s0, p, { money: 0 });
  const c = card('industry', ['brewery']);
  const s = withHand(s0, p, [c]);
  // brewery level1: £5 + 1 железо с рынка (железо не требует связи)
  const action = {
    type: 'build' as const,
    card: c.id,
    slot: 'stone-0',
    industry: 'brewery' as const,
    coal: [],
    iron: [{ kind: 'market' as const }],
  };
  expect(validate(s, p, action)).toMatchObject({ ok: false, reason: 'не хватает денег для постройки' });
});

// ---------- 8. уголь/железо: продажа на рынок, flip при опустошении ----------

test('build: угольная шахта, связанная с торговцем — продаёт весь уголь в рынок, переворачивается', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = { ...s0, coalMarket: 0 };
  s0 = withLink(s0, 'coalbrookdale--shrewsbury', p);
  const before = s0.players.find((x) => x.id === p)!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'coalbrookdale-2',
    industry: 'coal',
    coal: [],
    iron: [],
  });
  const tile = state.tiles['coalbrookdale-2']!;
  expect(tile.resources).toBe(0);
  expect(tile.flipped).toBe(true);
  expect(state.coalMarket).toBe(2); // produces=2 для угля уровня 1
  const after = state.players.find((x) => x.id === p)!;
  expect(after.money).toBeGreaterThan(before.money - 5); // £5 стоимость минус выручка от продажи
});

test('build: угольная шахта без связи с торговцем — уголь остаётся на жетоне, не продаётся', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'dudley-0',
    industry: 'coal',
    coal: [],
    iron: [],
  });
  const tile = state.tiles['dudley-0']!;
  expect(tile.resources).toBe(2);
  expect(tile.flipped).toBe(false);
});

test('build: литейный завод продаёт железо в рынок всегда (без связи), при полной продаже — flip', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = { ...s0, ironMarket: 0 };
  // уголь для стройки — свой же жетон шахты в той же локации (расстояние 0, связь не нужна)
  s0 = withTile(s0, 'dudley-0', { owner: 'p1', industry: 'coal', level: 1, flipped: false, resources: 5 });
  const c = card('industry', ['iron']);
  const s = withHand(s0, p, [c]);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'dudley-1',
    industry: 'iron',
    coal: [{ kind: 'tile', slot: 'dudley-0' }],
    iron: [],
  });
  const tile = state.tiles['dudley-1']!;
  expect(tile.resources).toBe(0);
  expect(tile.flipped).toBe(true);
  expect(state.ironMarket).toBe(4); // produces=4 для железа уровня 1
});

// ---------- 9. пивоварня: 1 бочка в каналы, 2 в ж/д ----------

test('build: пивоварня даёт 1 бочку в эпоху каналов', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'birmingham-2', { owner: 'p1', industry: 'iron', level: 1, flipped: false, resources: 5 });
  const c = card('industry', ['brewery']);
  const s = withHand(s0, p, [c]);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'stone-0',
    industry: 'brewery',
    coal: [],
    iron: [{ kind: 'tile', slot: 'birmingham-2' }],
  });
  expect(state.tiles['stone-0']!.resources).toBe(1);
});

test('build: пивоварня даёт 2 бочки в эпоху ж/д', () => {
  // уровень 1 пивоварни строится только в каналы (eras: canal); чтобы
  // проверить именно producesRail для ж/д, ставим matStack сразу на уровень 2
  // (eras: both) — какой жетон достаётся следующим, а не как он туда попал,
  // проверяется в тестах 5/10.
  let s0: GameState = { ...game(2), era: 'rail' };
  const p = s0.turnOrder[0]!;
  const basePlayer = s0.players.find((x) => x.id === p)!;
  s0 = patchPlayer(s0, p, { matStack: { ...basePlayer.matStack, brewery: [2, 2, 3, 3, 4] } });
  s0 = withTile(s0, 'birmingham-2', { owner: 'p1', industry: 'iron', level: 1, flipped: false, resources: 5 });
  const c = card('industry', ['brewery']);
  const s = withHand(s0, p, [c]);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'stone-0',
    industry: 'brewery',
    coal: [],
    iron: [{ kind: 'tile', slot: 'birmingham-2' }],
  });
  expect(state.tiles['stone-0']!.resources).toBe(2);
});

// ---------- 10. spentThisRound, hasBuiltOrLinked, matStack ----------

test('build: spentThisRound учитывает покупку с рынка, hasBuiltOrLinked=true, уровень снят с matStack', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const before = s0.players.find((x) => x.id === p)!;
  const c = card('industry', ['brewery']);
  const s = withHand(s0, p, [c]);
  const expectedMarketCost = ironBuyCost(s.ironMarket, 1);
  const { state } = apply(s, p, {
    type: 'build',
    card: c.id,
    slot: 'stone-0',
    industry: 'brewery',
    coal: [],
    iron: [{ kind: 'market' }],
  });
  const after = state.players.find((x) => x.id === p)!;
  const expectedTotal = 5 + expectedMarketCost; // brewery level1: £5
  expect(after.spentThisRound).toBe(expectedTotal);
  expect(after.money).toBe(before.money - expectedTotal);
  expect(after.hasBuiltOrLinked).toBe(true);
  expect(after.matStack.brewery.length).toBe(before.matStack.brewery.length - 1);
  expect(state.tiles['stone-0']!.level).toBe(1);
});

// ---------- 11. приоритет слотов с одним значком ----------

test('build: при свободном однозначковом слоте — строить в двузначковом слоте той же локации нельзя', () => {
  const s0 = game(2);
  const p = s0.turnOrder[0]!;
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  // cannock-0 = ['manufacturer','coal'] (два значка), cannock-1 = ['coal'] (один значок, свободен)
  const action = { type: 'build' as const, card: c.id, slot: 'cannock-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({
    ok: false,
    reason: 'сначала нужно занять клетку с одним значком этой отрасли',
  });
});

test('build: если однозначковый слот занят — двузначковый слот доступен', () => {
  let s0 = game(2);
  const p = s0.turnOrder[0]!;
  s0 = withTile(s0, 'cannock-1', { owner: 'p1', industry: 'coal', level: 1, flipped: false, resources: 0 });
  const c = card('industry', ['coal']);
  const s = withHand(s0, p, [c]);
  const action = { type: 'build' as const, card: c.id, slot: 'cannock-0', industry: 'coal' as const, coal: [], iron: [] };
  expect(validate(s, p, action)).toMatchObject({ ok: true });
});
