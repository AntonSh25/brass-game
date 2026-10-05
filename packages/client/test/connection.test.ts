import { expect, test } from 'vitest';
import type { PlayerView } from '@brass/engine';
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

// 'events' и 'presence' больше не отражаются в ConnState/reduce (M2, I4):
// - журнал ходов теперь читается из `view.log` (полная история партии от
//   сервера, приходит внутри самого PlayerView) — см. hud/Log.tsx и App.tsx;
// - presence живёт в отдельном PresenceStore (см. presenceStore.test.ts) и
//   обрабатывается в useConnection ДО вызова reduce, чтобы не дёргать общий
//   ре-рендер на каждое сообщение о курсоре соперника.
// `reduce` просто игнорирует оба этих типа сообщений (ветка default).
test('events/presence не меняют ConnState — reduce их игнорирует', () => {
  const afterEvents = reduce(initialConnState, {
    t: 'events',
    events: [{ type: 'income', player: 'p0', amount: 5 }],
  });
  expect(afterEvents).toBe(initialConnState);

  const afterPresence = reduce(initialConnState, {
    t: 'presence',
    from: 'p0',
    pointer: [1, 2, 3],
    hover: 'slot-a',
  });
  expect(afterPresence).toBe(initialConnState);
});

test('error выставляет error и увеличивает errorSeq (M1)', () => {
  const first = reduce(initialConnState, { t: 'error', reason: 'комната не найдена' });
  expect(first.error).toBe('комната не найдена');
  expect(first.errorSeq).toBe(initialConnState.errorSeq + 1);

  // Тот же текст ошибки ещё раз — errorSeq всё равно растёт (иначе эффекты,
  // завязанные на него как на dependency, не увидели бы "новой" ошибки).
  const second = reduce(first, { t: 'error', reason: 'комната не найдена' });
  expect(second.error).toBe('комната не найдена');
  expect(second.errorSeq).toBe(first.errorSeq + 1);
});

test('view запоминает canUndo (по умолчанию false)', () => {
  const view = { me: 'p0' } as unknown as PlayerView;
  expect(reduce(initialConnState, { t: 'view', view, seats: [], canUndo: true }).canUndo).toBe(true);
  expect(reduce(initialConnState, { t: 'view', view, seats: [] }).canUndo).toBe(false);
});

test('undone: запоминается, кто отменил ход, счётчик растёт на каждое сообщение', () => {
  const once = reduce(initialConnState, { t: 'undone', by: 'p1' });
  const twice = reduce(once, { t: 'undone', by: 'p1' });
  expect(once.undoneBy).toBe('p1');
  expect(twice.undoneSeq).toBe(once.undoneSeq + 1);
});
