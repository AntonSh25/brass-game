import { createGame, legalActions, validate, viewFor } from '@brass/engine';
import type { GameState } from '@brass/engine';
import { expect, test } from 'vitest';
import { chooseAction, seededRandom } from '../src/bot';

test('chooseAction: ход бота всегда легален', () => {
  const state = createGame(['p0', 'p1'], 3);
  const me = state.turnOrder[state.turnIndex]!;
  const view = viewFor(state, me);
  const rand = seededRandom(7);
  for (let i = 0; i < 50; i++) {
    const action = chooseAction(view, rand)!;
    expect(validate(state, me, action).ok).toBe(true);
  }
});

test('chooseAction: не в свой ход → null', () => {
  const state = createGame(['p0', 'p1'], 3);
  const other = state.turnOrder.find((id) => id !== state.turnOrder[state.turnIndex])!;
  const view = viewFor(state, other);
  expect(legalActions(view as unknown as GameState, other)).toHaveLength(0);
  expect(chooseAction(view, seededRandom(1))).toBeNull();
});

test('seededRandom детерминирован и в [0, 1)', () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  for (let i = 0; i < 20; i++) {
    const x = a();
    expect(x).toBe(b());
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(1);
  }
});

test('chooseAction: при достатке денег бот не берёт заём, если есть что строить', () => {
  const state = createGame(['p0', 'p1'], 3);
  const me = state.turnOrder[state.turnIndex]!;
  const view = viewFor(state, me);
  const rand = seededRandom(11);
  for (let i = 0; i < 1000; i++) {
    expect(chooseAction(view, rand)!.type).not.toBe('loan');
  }
});
