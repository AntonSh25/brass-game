import { createGame, legalActions, validate, viewFor } from '@brass/engine';
import type { Action, GameState, PlayerView } from '@brass/engine';
import { describe, expect, test } from 'vitest';
import {
  actionAvailability,
  asState,
  buildTargets,
  developChoices,
  networkFirstLinks,
  withCard,
} from '../src/turn/targets';

function setup(seed = 1, patch?: (s: GameState, me: string) => GameState) {
  let state = createGame(['p1', 'p2'], seed);
  const me = state.turnOrder[state.turnIndex]!;
  if (patch) state = patch(state, me);
  const view = viewFor(state, me);
  const actions = legalActions(asState(view), me);
  const hand = view.players.find((p) => p.id === me)!.hand!;
  return { state, view, me, actions, hand };
}

function ok(view: PlayerView, action: Action): boolean {
  return validate(asState(view), view.me, action).ok;
}

describe('withCard', () => {
  test('подменяет карту у pass/loan/network/develop/sell, scout не трогает', () => {
    const pass: Action = { type: 'pass', card: 'a' };
    expect(withCard(pass, 'b')).toEqual({ type: 'pass', card: 'b' });
    const scout: Action = { type: 'scout', cards: ['a', 'b', 'c'] };
    expect(withCard(scout, 'z')).toBe(scout);
  });
});

describe('buildTargets', () => {
  test('для каждой карты руки — только build-ходы этой карты, сгруппированные по слоту', () => {
    const { actions, hand } = setup();
    for (const card of hand) {
      const targets = buildTargets(actions, card.id);
      const expected = actions.filter((a) => a.type === 'build' && a.card === card.id);
      const flat = [...targets.values()].flat();
      expect(flat).toHaveLength(expected.length);
      for (const [slot, options] of targets) {
        expect(options.every((o) => o.slot === slot && o.card === card.id)).toBe(true);
      }
    }
  });
});

describe('networkFirstLinks', () => {
  test('с картой, отличной от первой в руке, варианты есть и проходят validate', () => {
    const { view, actions, hand } = setup();
    const card = hand[hand.length - 1]!.id;
    const links = networkFirstLinks(view, actions, card);
    expect(links.size).toBeGreaterThan(0);
    for (const action of links.values()) {
      expect(action.card).toBe(card);
      expect(ok(view, action)).toBe(true);
    }
  });
});

describe('developChoices', () => {
  test('с последней картой руки все варианты проходят validate', () => {
    const { view, actions, hand } = setup();
    const card = hand[hand.length - 1]!.id;
    const choices = developChoices(view, actions, card);
    expect(choices.length).toBeGreaterThan(0);
    for (const action of choices) {
      expect(action.card).toBe(card);
      expect(ok(view, action)).toBe(true);
    }
  });
});

describe('actionAvailability', () => {
  test('на старте пас и заём доступны', () => {
    const { view, actions, hand } = setup();
    const av = actionAvailability(view, actions, hand[0]!.id);
    expect(av.pass.enabled).toBe(true);
    expect(av.loan.enabled).toBe(true);
    expect(av.network.enabled).toBe(true);
  });

  test('разведка недоступна с джокером в руке — причина по-русски (Review Focus 5)', () => {
    const { view, actions, hand } = setup(1, (s, me) => ({
      ...s,
      players: s.players.map((p) =>
        p.id === me ? { ...p, hand: [...p.hand.slice(0, -1), { id: 'wild-x', kind: 'wild-location' as const }] } : p,
      ),
    }));
    const av = actionAvailability(view, actions, hand[0]!.id);
    expect(av.scout.enabled).toBe(false);
    expect(av.scout.reason).toMatch(/[а-я]/);
  });

  test('разведка недоступна, если в руке меньше трёх карт', () => {
    const { view, actions, hand } = setup(1, (s, me) => ({
      ...s,
      players: s.players.map((p) => (p.id === me ? { ...p, hand: p.hand.slice(0, 2) } : p)),
    }));
    const av = actionAvailability(view, actions, hand[0]!.id);
    expect(av.scout.enabled).toBe(false);
    expect(av.scout.reason).toMatch(/[а-я]/);
  });

  test('вне своего хода (actions пуст) всё недоступно', () => {
    const { view, hand } = setup();
    const av = actionAvailability(view, [], hand[0]!.id);
    for (const mode of Object.values(av)) expect(mode.enabled).toBe(false);
  });
});
