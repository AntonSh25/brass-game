import { expect, test } from 'vitest';
import type { GameEvent, PlayerView } from '@brass/engine';
import type { SeatInfo, ServerMsg } from '@brass/server/src/protocol';
import { initialConnState, reduce } from '../src/net/reducer';

function seat(id: string, overrides: Partial<SeatInfo> = {}): SeatInfo {
  return { id, name: id, color: 'red', connected: true, host: id === 'p0', ...overrides };
}

test('joined сохраняет room и me', () => {
  const msg: ServerMsg = { t: 'joined', room: 'AAAAA', token: 'tok', me: 'p0' };
  const next = reduce(initialConnState, msg);
  expect(next.room).toBe('AAAAA');
  expect(next.me).toBe('p0');
});

test('lobby обновляет seats и started', () => {
  const seats = [seat('p0'), seat('p1', { host: false, color: 'blue' })];
  const msg: ServerMsg = { t: 'lobby', room: 'AAAAA', seats, started: false };
  const next = reduce(initialConnState, msg);
  expect(next.seats).toEqual(seats);
  expect(next.started).toBe(false);
});

test('view обновляет view и seats', () => {
  const seats = [seat('p0')];
  const view = { me: 'p0' } as unknown as PlayerView;
  const msg: ServerMsg = { t: 'view', view, seats };
  const next = reduce(initialConnState, msg);
  expect(next.view).toBe(view);
  expect(next.seats).toEqual(seats);
  expect(next.started).toBe(true);
});

test('events дописывает в log, не больше 200 последних', () => {
  const events: GameEvent[] = Array.from({ length: 250 }, (_, i) => ({
    type: 'income',
    player: 'p0',
    amount: i,
  }));
  const msg: ServerMsg = { t: 'events', events };
  const next = reduce(initialConnState, msg);

  expect(next.lastEvents).toBe(events);
  expect(next.lastEvents.length).toBe(250);
  expect(next.log.length).toBe(200);
  // хвост — последние 200 из батча (индексы 50..249)
  expect(next.log[0]).toEqual({ type: 'income', player: 'p0', amount: 50 });
  expect(next.log[next.log.length - 1]).toEqual({ type: 'income', player: 'p0', amount: 249 });
});

test('events накапливается через несколько сообщений с общим лимитом 200', () => {
  const batch1: GameEvent[] = Array.from({ length: 150 }, (_, i) => ({
    type: 'income',
    player: 'p0',
    amount: i,
  }));
  const batch2: GameEvent[] = Array.from({ length: 100 }, (_, i) => ({
    type: 'income',
    player: 'p1',
    amount: i,
  }));

  const afterFirst = reduce(initialConnState, { t: 'events', events: batch1 });
  expect(afterFirst.log.length).toBe(150);

  const afterSecond = reduce(afterFirst, { t: 'events', events: batch2 });
  expect(afterSecond.log.length).toBe(200);
  expect(afterSecond.lastEvents).toBe(batch2);
  // первые 50 событий batch1 должны были "вытесниться" лимитом
  expect(afterSecond.log[0]).toEqual({ type: 'income', player: 'p0', amount: 50 });
  expect(afterSecond.log[afterSecond.log.length - 1]).toEqual({ type: 'income', player: 'p1', amount: 99 });
});

test('presence обновляет запись по from', () => {
  const first = reduce(initialConnState, {
    t: 'presence',
    from: 'p0',
    pointer: [1, 2, 3],
    hover: 'slot-a',
  });
  expect(first.presence).toEqual({ p0: { pointer: [1, 2, 3], hover: 'slot-a' } });

  const second = reduce(first, {
    t: 'presence',
    from: 'p1',
    pointer: null,
    hover: null,
  });
  expect(second.presence).toEqual({
    p0: { pointer: [1, 2, 3], hover: 'slot-a' },
    p1: { pointer: null, hover: null },
  });

  const updated = reduce(second, {
    t: 'presence',
    from: 'p0',
    pointer: null,
    hover: 'slot-b',
  });
  expect(updated.presence.p0).toEqual({ pointer: null, hover: 'slot-b' });
  expect(updated.presence.p1).toEqual({ pointer: null, hover: null });
});

test('error выставляет error', () => {
  const next = reduce(initialConnState, { t: 'error', reason: 'комната не найдена' });
  expect(next.error).toBe('комната не найдена');
});
