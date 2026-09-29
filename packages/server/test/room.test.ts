import { expect, test } from 'vitest';
import { Room } from '../src/room';

function room(): Room {
  return new Room('AAAAA', 12345);
}

test('addPlayer: добавление 2 игроков', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  expect(a.id).toBe('p0');
  expect(b.id).toBe('p1');
  expect(typeof a.token).toBe('string');
  expect(a.token).not.toBe(b.token);
  expect(a.token.length).toBeGreaterThanOrEqual(24);
});

test('setColor: цвета уникальны — занятый цвет даёт ошибку', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  expect(r.setColor(a.id, 'red')).toMatchObject({ ok: true });
  expect(r.setColor(b.id, 'red')).toMatchObject({ ok: false });
  expect(r.setColor(b.id, 'blue')).toMatchObject({ ok: true });
});

test('setColor после старта — ошибка «Игра уже началась»', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  r.addPlayer('Боб');
  expect(r.start(a.id)).toMatchObject({ ok: true });
  const result = r.setColor(a.id, 'green');
  expect(result).toMatchObject({ ok: false, reason: 'Игра уже началась' });
});

test('start: не-хостом — ошибка', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  expect(a.id).toBe('p0'); // хост — первый
  const result = r.start(b.id);
  expect(result).toMatchObject({ ok: false });
});

test('start: при 1 игроке — ошибка', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const result = r.start(a.id);
  expect(result).toMatchObject({ ok: false });
});

test('addPlayer после старта — ошибка «Игра уже началась»', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  r.addPlayer('Боб');
  const started = r.start(a.id);
  expect(started).toMatchObject({ ok: true });
  expect(() => r.addPlayer('Вера')).toThrow('Игра уже началась');
});

test('handleAction не в свой ход — {ok:false}, viewFor не изменился', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  r.start(a.id);

  const viewBefore = r.viewFor(a.id);
  // ход первого в turnOrder — найдём того, чей ход НЕ настал
  const state1 = r.viewFor(a.id)!;
  const currentTurnPlayer = state1.turnOrder[state1.turnIndex]!;
  const notCurrentId = currentTurnPlayer === a.id ? b.id : a.id;
  const notCurrentHand = r.viewFor(notCurrentId)!.players.find((p) => p.id === notCurrentId)!.hand!;
  const card = notCurrentHand[0]!;

  const result = r.handleAction(notCurrentId, { type: 'pass', card: card.id });
  expect(result.ok).toBe(false);

  const viewAfter = r.viewFor(a.id);
  expect(viewAfter).toEqual(viewBefore);
});

test('handleAction валидный pass — {ok:true}, ход перешёл', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  r.start(a.id);

  const state1 = r.viewFor(a.id)!;
  const currentId = state1.turnOrder[state1.turnIndex]!;
  const currentHand = r.viewFor(currentId)!.players.find((p) => p.id === currentId)!.hand!;
  const card = currentHand[0]!;

  const result = r.handleAction(currentId, { type: 'pass', card: card.id });
  expect(result.ok).toBe(true);

  const stateAfter = r.viewFor(a.id)!;
  // после единственного стартового действия (1 действие в 1м раунде канальной эпохи)
  // ход должен был перейти к следующему игроку в turnOrder
  const otherId = currentId === a.id ? b.id : a.id;
  expect(stateAfter.turnOrder[stateAfter.turnIndex]).toBe(otherId);
});

test('resume(token) возвращает тот же id; неверный токен — null', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  expect(r.resume(a.token)).toBe(a.id);
  expect(r.resume('несуществующий-токен')).toBeNull();
});
