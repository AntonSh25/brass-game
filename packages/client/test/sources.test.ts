import { createGame, linkId, validate, viewFor } from '@brass/engine';
import type { Action, GameState, PlacedTile, PlayerView } from '@brass/engine';
import { expect, test } from 'vitest';
import { draftChoices } from '../src/turn/sources';
import { asState } from '../src/turn/targets';

const RAW_IDS = /\b(birmingham|dudley|coventry|walsall|coalbrookdale|market|tile)\b/;

const placed = (industry: PlacedTile['industry'], owner: string, resources: number): PlacedTile => ({
  owner,
  industry,
  level: 1,
  flipped: false,
  resources,
});

/** Партия на двоих, ход `me`; рука заменена одной картой-локацией `location`, на поле — `tiles`/`links`. */
function scenario(location: string, tiles: Record<string, PlacedTile>, links: [string, string][]) {
  const base = createGame(['p1', 'p2'], 1);
  const me = base.turnOrder[base.turnIndex]!;
  const state: GameState = {
    ...base,
    tiles: { ...base.tiles, ...tiles },
    links: Object.fromEntries(links.map(([a, b]) => [linkId(a, b), me])),
    players: base.players.map((p) =>
      p.id === me ? { ...p, hasBuiltOrLinked: true, hand: [{ id: 'c1', kind: 'location' as const, location }] } : p,
    ),
  };
  return { view: viewFor(state, me) };
}

function ok(view: PlayerView, action: Action): boolean {
  return validate(asState(view), view.me, action).ok;
}

test('без ресурсов выбирать нечего', () => {
  const { view } = scenario('birmingham', {}, []);
  expect(draftChoices(view, { type: 'pass', card: 'c1' })).toEqual([]);
  expect(
    draftChoices(view, { type: 'build', card: 'c1', slot: 'birmingham-0', industry: 'cotton', coal: [], iron: [] }),
  ).toEqual([]);
});

test('уголь из двух равноудалённых шахт: предлагается вторая шахта, и ход с ней валиден', () => {
  const { view } = scenario(
    'birmingham',
    { 'dudley-0': placed('coal', 'p2', 1), 'coventry-0': placed('coal', 'p2', 1) },
    [
      ['birmingham', 'dudley'],
      ['birmingham', 'coventry'],
    ],
  );
  const draft: Action = {
    type: 'build',
    card: 'c1',
    slot: 'birmingham-2',
    industry: 'iron',
    coal: [{ kind: 'tile', slot: 'dudley-0' }],
    iron: [],
  };
  expect(ok(view, draft)).toBe(true);

  const choices = draftChoices(view, draft);
  expect(choices).toHaveLength(1);
  const [coal] = choices;
  expect(coal!.alternatives).toHaveLength(1);
  const alt = coal!.alternatives[0]!.action;
  expect(alt).toMatchObject({ coal: [{ kind: 'tile', slot: 'coventry-0' }] });
  expect(ok(view, alt)).toBe(true);
});

test('железо с двух жетонов: предлагается другой жетон; рынок не предлагается, пока есть железо на поле', () => {
  const { view } = scenario(
    'walsall',
    { 'dudley-1': placed('iron', 'p2', 2), 'coalbrookdale-1': placed('iron', 'p2', 2) },
    [],
  );
  const draft: Action = {
    type: 'build',
    card: 'c1',
    slot: 'walsall-1',
    industry: 'brewery',
    coal: [],
    iron: [{ kind: 'tile', slot: 'dudley-1' }],
  };
  expect(ok(view, draft)).toBe(true);

  const [iron] = draftChoices(view, draft);
  expect(iron!.alternatives.map((a) => a.action)).toEqual([
    { ...draft, iron: [{ kind: 'tile', slot: 'coalbrookdale-1' }] },
  ]);
});

test('подписи выбора — по-русски, без сырых id', () => {
  const { view } = scenario(
    'walsall',
    { 'dudley-1': placed('iron', 'p2', 2), 'coalbrookdale-1': placed('iron', 'p2', 2) },
    [],
  );
  const draft: Action = {
    type: 'build',
    card: 'c1',
    slot: 'walsall-1',
    industry: 'brewery',
    coal: [],
    iron: [{ kind: 'tile', slot: 'dudley-1' }],
  };
  for (const choice of draftChoices(view, draft)) {
    for (const text of [choice.label, choice.current, ...choice.alternatives.map((a) => a.label)]) {
      expect(text).not.toMatch(RAW_IDS);
      expect(text).toMatch(/[а-яА-Я]/);
    }
  }
});
