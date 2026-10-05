import { createGame, viewFor } from '@brass/engine';
import type { GameEvent, PlayerView } from '@brass/engine';
import { expect, test } from 'vitest';
import { soundsFor } from '../src/sound/sounds';

function base(): PlayerView {
  const state = createGame(['p0', 'p1'], 1);
  return viewFor(state, 'p0');
}

const act = (player: string): GameEvent => ({ type: 'action', player, action: { type: 'pass', card: 'x' }, text: '' });

function withTurn(v: PlayerView, id: string, log = v.log): PlayerView {
  return { ...v, turnOrder: ['p0', 'p1'], turnIndex: id === 'p0' ? 0 : 1, log };
}

test('первый view (вход, переподключение) — тишина (Review Focus 4)', () => {
  expect(soundsFor(null, base())).toEqual([]);
});

test('ход соперника — звук хода; если ход перешёл ко мне — ещё и «ваш ход»', () => {
  const prev = withTurn(base(), 'p1', []);
  expect(soundsFor(prev, withTurn(base(), 'p1', [act('p1')]))).toEqual(['move']);
  expect(soundsFor(prev, withTurn(base(), 'p0', [act('p1')]))).toEqual(['move', 'myTurn']);
});

test('свой ход — без звука хода (его и так видно)', () => {
  const prev = withTurn(base(), 'p0', []);
  expect(soundsFor(prev, withTurn(base(), 'p1', [act('p0')]))).toEqual([]);
});

test('конец эпохи и конец партии', () => {
  const prev = withTurn(base(), 'p1', []);
  const era: GameEvent = { type: 'era-end', era: 'canal', vp: {} };
  expect(soundsFor(prev, withTurn(base(), 'p1', [act('p1'), era]))).toContain('era');
  const end: GameEvent = { type: 'game-end', ranking: ['p0', 'p1'] };
  const finished = { ...withTurn(base(), 'p1', [act('p1'), end]), phase: 'finished' as const };
  expect(soundsFor(prev, finished)).toEqual(['gameEnd']);
});

test('отмена хода (журнал укоротился) — тишина', () => {
  const prev = withTurn(base(), 'p1', [act('p0'), act('p0')]);
  expect(soundsFor(prev, withTurn(base(), 'p0', [act('p0')]))).toEqual([]);
});
