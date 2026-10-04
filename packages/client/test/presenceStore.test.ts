import { expect, test, vi } from 'vitest';
import { createPresenceStore } from '../src/net/presenceStore';

test('getSnapshot: изначально пусто', () => {
  const store = createPresenceStore();
  expect(store.getSnapshot()).toEqual({});
});

test('setEntry: обновляет запись по from, не трогая записи других игроков', () => {
  const store = createPresenceStore();
  store.setEntry('p0', { pointer: [1, 2, 3], hover: 'slot-a' });
  expect(store.getSnapshot()).toEqual({ p0: { pointer: [1, 2, 3], hover: 'slot-a' } });

  store.setEntry('p1', { pointer: null, hover: null });
  expect(store.getSnapshot()).toEqual({
    p0: { pointer: [1, 2, 3], hover: 'slot-a' },
    p1: { pointer: null, hover: null },
  });

  store.setEntry('p0', { pointer: null, hover: 'slot-b' });
  expect(store.getSnapshot()).toEqual({
    p0: { pointer: null, hover: 'slot-b' },
    p1: { pointer: null, hover: null },
  });
});

test('setEntry: снэпшот — новая ссылка на каждое изменение (для useSyncExternalStore)', () => {
  const store = createPresenceStore();
  const before = store.getSnapshot();
  store.setEntry('p0', { pointer: [0, 0, 0], hover: null });
  const after = store.getSnapshot();
  expect(after).not.toBe(before);
});

test('subscribe: уведомляет подписчиков на каждый setEntry, не уведомляет после отписки', () => {
  const store = createPresenceStore();
  const listener = vi.fn();
  const unsubscribe = store.subscribe(listener);

  store.setEntry('p0', { pointer: [1, 1, 1], hover: null });
  expect(listener).toHaveBeenCalledTimes(1);

  store.setEntry('p1', { pointer: null, hover: null });
  expect(listener).toHaveBeenCalledTimes(2);

  unsubscribe();
  store.setEntry('p0', { pointer: [2, 2, 2], hover: null });
  expect(listener).toHaveBeenCalledTimes(2);
});

test('subscribe: несколько подписчиков уведомляются независимо', () => {
  const store = createPresenceStore();
  const a = vi.fn();
  const b = vi.fn();
  store.subscribe(a);
  const unsubscribeB = store.subscribe(b);

  store.setEntry('p0', { pointer: null, hover: 'x' });
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).toHaveBeenCalledTimes(1);

  unsubscribeB();
  store.setEntry('p0', { pointer: null, hover: 'y' });
  expect(a).toHaveBeenCalledTimes(2);
  expect(b).toHaveBeenCalledTimes(1);
});
