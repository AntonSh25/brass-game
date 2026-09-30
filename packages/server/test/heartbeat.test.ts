import { expect, test, vi } from 'vitest';
import { heartbeatTick, type HeartbeatTarget } from '../src/heartbeat';

function fakeTarget(isAlive: boolean): HeartbeatTarget {
  return { isAlive, terminate: vi.fn(), ping: vi.fn() };
}

test('heartbeatTick: живой сокет получает новый ping и переходит "под подозрение"', () => {
  const target = fakeTarget(true);
  heartbeatTick([target]);
  expect(target.ping).toHaveBeenCalledTimes(1);
  expect(target.terminate).not.toHaveBeenCalled();
  expect(target.isAlive).toBe(false);
});

test('heartbeatTick: сокет, не ответивший pong с прошлого тика, обрывается — новый ping не шлётся', () => {
  const target = fakeTarget(false);
  heartbeatTick([target]);
  expect(target.terminate).toHaveBeenCalledTimes(1);
  expect(target.ping).not.toHaveBeenCalled();
});

test('heartbeatTick: цикл жив→pong→жив продолжает пинговаться, не обрывается', () => {
  const target = fakeTarget(true);
  heartbeatTick([target]); // тик 1: ping, isAlive -> false ("под подозрением")
  target.isAlive = true; // симулируем обработчик 'pong'
  heartbeatTick([target]); // тик 2: жив — снова ping
  expect(target.terminate).not.toHaveBeenCalled();
  expect(target.ping).toHaveBeenCalledTimes(2);
});

test('heartbeatTick: несколько сокетов обрабатываются независимо', () => {
  const alive = fakeTarget(true);
  const dead = fakeTarget(false);
  heartbeatTick([alive, dead]);
  expect(alive.ping).toHaveBeenCalledTimes(1);
  expect(alive.terminate).not.toHaveBeenCalled();
  expect(dead.terminate).toHaveBeenCalledTimes(1);
  expect(dead.ping).not.toHaveBeenCalled();
});
