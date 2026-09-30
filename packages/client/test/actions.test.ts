import { createGame, legalActions, viewFor } from '@brass/engine';
import type { Action, GameState, PlayerView } from '@brass/engine';
import { describe, expect, test } from 'vitest';
import { describeAction, groupActions, rankPlayers } from '../src/hud/actions';

// Слова, которые НЕ должны встречаться в русском описании действия «как
// есть» — сырые латинские id отраслей/локаций/слотов (constraints.md:
// «Все тексты интерфейса ... на русском»). Проверяем словом-границей, чтобы
// не зацепить случайные подстроки в русских названиях.
const RAW_INDUSTRY_IDS = /\b(cotton|manufacturer|pottery|coal|iron|brewery)\b/;

function freshView(seed = 1): { state: GameState; view: PlayerView; me: string } {
  const state = createGame(['p1', 'p2'], seed);
  const me = state.turnOrder[state.turnIndex]!;
  return { state, view: viewFor(state, me), me };
}

describe('groupActions', () => {
  test('на старте партии содержит группы pass и loan', () => {
    const { view, me } = freshView();
    const actions = legalActions(view as unknown as GameState, me);
    const menu = groupActions(actions, view);

    expect(menu.find((g) => g.type === 'pass')).toBeDefined();
    expect(menu.find((g) => g.type === 'loan')).toBeDefined();
    for (const group of menu) {
      expect(group.options.length).toBeGreaterThan(0);
      expect(group.options.length).toBe(new Set(group.options.map((o) => o.key)).size);
    }
  });

  test('для игрока не в свой ход legalActions пуст -> меню пустое (Review Focus 5)', () => {
    const { state, me } = freshView();
    const otherId = state.turnOrder.find((id) => id !== me)!;
    const otherView = viewFor(state, otherId);
    const actions = legalActions(otherView as unknown as GameState, otherId);

    expect(actions).toHaveLength(0);
    expect(groupActions(actions, otherView)).toHaveLength(0);
  });
});

describe('describeAction', () => {
  test('build: непустая русская строка без латинских id отраслей', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const action: Action = {
      type: 'build',
      card: myPlayer.hand![0]!.id,
      slot: 'dudley-0',
      industry: 'coal',
      coal: [],
      iron: [],
    };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
    expect(label).not.toMatch(RAW_INDUSTRY_IDS);
    expect(label).not.toContain('dudley-0');
    expect(label).toContain('£');
  });

  test('network (эпоха каналов): непустая русская строка, упоминает £3', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const action: Action = {
      type: 'network',
      card: myPlayer.hand![0]!.id,
      links: ['birmingham--coventry'],
      coal: [],
      beer: [],
    };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
    expect(label).not.toMatch(RAW_INDUSTRY_IDS);
    expect(label).toContain('£3');
  });

  test('network (эпоха ж/д, уголь с рынка): помечает источник угля', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const railView: PlayerView = { ...view, era: 'rail' };
    const action: Action = {
      type: 'network',
      card: myPlayer.hand![0]!.id,
      links: ['birmingham--coventry'],
      coal: [{ kind: 'market' }],
      beer: [],
    };
    const label = describeAction(action, railView);
    // £5 базовая цена одной ж/д + £1 за куб угля с полного рынка (COAL_PRICES[0] === 1).
    expect(label).toContain('£6');
    expect(label).toContain('уголь с рынка');
  });

  test('develop: непустая русская строка без латинских id отраслей', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const action: Action = {
      type: 'develop',
      card: myPlayer.hand![0]!.id,
      industries: ['coal', 'iron'],
      iron: [],
    };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
    expect(label).not.toMatch(RAW_INDUSTRY_IDS);
  });

  test('sell: непустая русская строка, отмечает пиво у торговца', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const sellView: PlayerView = {
      ...view,
      tiles: {
        ...view.tiles,
        'stoke-on-trent-0': {
          owner: me,
          industry: 'cotton',
          level: 1,
          flipped: false,
          resources: 0,
        },
      },
    };
    const action: Action = {
      type: 'sell',
      card: myPlayer.hand![0]!.id,
      sales: [
        {
          slot: 'stoke-on-trent-0',
          merchant: 'shrewsbury',
          merchantIndex: 0,
          beer: [{ kind: 'merchant', merchant: 'shrewsbury', index: 0 }],
        },
      ],
    };
    const label = describeAction(action, sellView);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
    expect(label).not.toMatch(RAW_INDUSTRY_IDS);
    expect(label).not.toContain('stoke-on-trent-0');
    expect(label).toContain('пиво у торговца');
  });

  test('loan: непустая русская строка', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const action: Action = { type: 'loan', card: myPlayer.hand![0]!.id };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
  });

  test('scout: непустая русская строка', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const hand = myPlayer.hand!;
    const action: Action = { type: 'scout', cards: [hand[0]!.id, hand[1]!.id, hand[2]!.id] };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
  });

  test('pass: непустая русская строка', () => {
    const { view, me } = freshView();
    const myPlayer = view.players.find((p) => p.id === me)!;
    const action: Action = { type: 'pass', card: myPlayer.hand![0]!.id };
    const label = describeAction(action, view);
    expect(label.length).toBeGreaterThan(0);
    expect(label).toMatch(/[а-яё]/i);
  });
});

describe('rankPlayers', () => {
  test('сортирует по ОП, затем уровню дохода, затем деньгам', () => {
    const { view } = freshView();
    const [a, b] = view.players;
    const patched: PlayerView = {
      ...view,
      players: [
        { ...a!, vp: 10, incomePos: 10, money: 5 },
        { ...b!, vp: 20, incomePos: 5, money: 100 },
      ],
    };
    expect(rankPlayers(patched)).toEqual([b!.id, a!.id]);
  });
});
