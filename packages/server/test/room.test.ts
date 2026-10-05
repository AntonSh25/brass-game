import { expect, test } from 'vitest';
import { legalActions } from '@brass/engine';
import type { GameState } from '@brass/engine';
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
  const result = r.setColor(a.id, 'purple');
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

// M6 (final-fix-brief.md): имя обрезается и валидируется 1..24 символа.
const CYRILLIC = /[Ѐ-ӿ]/;

test('addPlayer: пустое/пробельное или слишком длинное имя — ошибка «Имя: от 1 до 24 символов»', () => {
  const r = room();
  expect(() => r.addPlayer('')).toThrow('Имя: от 1 до 24 символов');
  expect(() => r.addPlayer('   ')).toThrow('Имя: от 1 до 24 символов');
  expect(() => r.addPlayer('а'.repeat(25))).toThrow('Имя: от 1 до 24 символов');
});

test('addPlayer: сообщение об ошибке имени — на кириллице (M9)', () => {
  const r = room();
  try {
    r.addPlayer('');
    expect.unreachable();
  } catch (err) {
    expect(CYRILLIC.test((err as Error).message)).toBe(true);
  }
});

test('addPlayer: имя обрезается пробелами по краям, 24 символа — граница ещё легальна', () => {
  const r = room();
  const a = r.addPlayer('  Алиса  ');
  expect(r.seats()[0]!.name).toBe('Алиса');
  const b = r.addPlayer('а'.repeat(24));
  expect(r.seats()[1]!.name).toBe('а'.repeat(24));
  expect(b.id).toBe('p1');
});

// M9 (final-fix-brief.md): за несколько ходов подряд ни одно сообщение,
// которое "увидел" бы игрок B (его view после каждого хода + events каждого
// хода), не содержит id карты, которая на момент окончания партии оказалась
// в руке или в колоде A — обращаемся к внутреннему состоянию Room напрямую
// (оно приватное в типах, но тест намеренно обходит это касанием `state`),
// как и просит final-fix-brief.md («via the room's internal state accessible
// in test»). `Room` не шлёт сеть сама — server.ts сериализует ответ ровно
// через `JSON.stringify(msg)`, так что `JSON.stringify` тут — тот же самый
// "сырой" формат, который реально уйдёт по сети.
test('за несколько ходов ни одно сообщение для B не содержит id карт из итоговых руки/колоды A', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  r.start(a.id);

  const rawForB: string[] = [];

  for (let i = 0; i < 8; i++) {
    const state = r.viewFor(a.id)!;
    if (state.phase === 'finished') break;
    const currentId = state.turnOrder[state.turnIndex]!;
    const currentHand = r.viewFor(currentId)!.players.find((p) => p.id === currentId)!.hand!;
    const card = currentHand[0];
    if (!card) break;
    const result = r.handleAction(currentId, { type: 'pass', card: card.id });
    expect(result.ok).toBe(true);
    if (result.ok) rawForB.push(JSON.stringify(result.events));
    rawForB.push(JSON.stringify(r.viewFor(b.id)));
  }

  const internal = (
    r as unknown as {
      state: { deck: { id: string }[]; players: { id: string; hand: { id: string }[] }[] };
    }
  ).state;
  const secretIds = [
    ...internal.players.find((p) => p.id === a.id)!.hand.map((c) => c.id),
    ...internal.deck.map((c) => c.id),
  ];

  expect(secretIds.length).toBeGreaterThan(0);
  for (const id of secretIds) {
    for (const raw of rawForB) {
      expect(raw.includes(`"${id}"`)).toBe(false);
    }
  }
});

function startedRoom() {
  const r = room();
  const a = r.addPlayer('Алиса');
  r.addPlayer('Боб');
  r.start(a.id);
  return r;
}

function currentId(r: Room): string {
  const v = r.viewFor('p0')!;
  return v.turnOrder[v.turnIndex]!;
}

function passFor(r: Room, id: string) {
  const v = r.viewFor(id)!;
  return legalActions(v as unknown as GameState, id).find((a) => a.type === 'pass')!;
}

test('отмена: после старта отменять нечего', () => {
  const r = startedRoom();
  expect(r.canUndo('p0')).toBe(false);
  expect(r.canUndo('p1')).toBe(false);
});

/** Раунд 1 (по одному действию на игрока) — оба пасуют; дальше у каждого по 2 действия. */
function toRound2(r: Room): void {
  for (let i = 0; i < 2; i++) {
    const p = currentId(r);
    r.handleAction(p, passFor(r, p));
  }
}

test('отмена своего последнего хода возвращает состояние до него', () => {
  const r = startedRoom();
  toRound2(r);
  const p = currentId(r);
  const before = r.viewFor(p);
  expect(r.handleAction(p, passFor(r, p))).toMatchObject({ ok: true }); // первое из двух действий — карты не добираются
  expect(r.canUndo(p)).toBe(true);
  expect(r.undo(p)).toMatchObject({ ok: true });
  expect(r.viewFor(p)).toEqual(before);
  expect(r.canUndo(p)).toBe(false);
});

test('ход, после которого игрок добрал карты из колоды, отменить нельзя (скрытая информация)', () => {
  const r = startedRoom();
  const p = currentId(r);
  const deckBefore = r.viewFor(p)!.deckCount;
  r.handleAction(p, passFor(r, p)); // единственное действие раунда 1 — конец очереди, добор из колоды
  expect(r.viewFor(p)!.deckCount).toBeLessThan(deckBefore);
  expect(r.canUndo(p)).toBe(false);
  expect(r.undo(p)).toMatchObject({ ok: false });
});

test('отменить чужой ход нельзя', () => {
  const r = startedRoom();
  toRound2(r);
  const p = currentId(r);
  r.handleAction(p, passFor(r, p));
  const other = p === 'p0' ? 'p1' : 'p0';
  expect(r.canUndo(other)).toBe(false);
  expect(r.undo(other)).toMatchObject({ ok: false });
});

test('после следующего хода (даже своего) отменить предыдущий уже нельзя', () => {
  const r = startedRoom();
  toRound2(r);
  const p = currentId(r);
  r.handleAction(p, passFor(r, p));
  expect(r.canUndo(p)).toBe(true);
  const q = currentId(r);
  r.handleAction(q, passFor(r, q)); // второе действие (то же игрока или следующего) — снимок перезаписан
  expect(r.undo(p)).toMatchObject({ ok: false });
});

test('addBot: хост добавляет бота до старта, бот помечен и «в сети»', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  expect(r.addBot(a.id)).toMatchObject({ ok: true });
  const bot = r.seats()[1]!;
  expect(bot.bot).toBe(true);
  expect(bot.connected).toBe(true);
  expect(r.isBot(bot.id)).toBe(true);
  expect(r.isBot(a.id)).toBe(false);
});

test('addBot: не хост — ошибка; больше 4 мест — ошибка; после старта — ошибка', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  expect(r.addBot(b.id)).toMatchObject({ ok: false });
  r.addBot(a.id);
  r.addBot(a.id);
  expect(r.addBot(a.id)).toMatchObject({ ok: false });
  const r2 = room();
  const h = r2.addPlayer('Хост');
  r2.addBot(h.id);
  r2.start(h.id);
  expect(r2.addBot(h.id)).toMatchObject({ ok: false });
});

test('removeBot: хост убирает бота, человека убрать нельзя', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  const b = r.addPlayer('Боб');
  r.addBot(a.id);
  const botId = r.seats().find((s) => s.bot)!.id;
  expect(r.removeBot(a.id, b.id)).toMatchObject({ ok: false });
  expect(r.removeBot(a.id, botId)).toMatchObject({ ok: true });
  expect(r.seats().some((s) => s.bot)).toBe(false);
});

test('хост и бот: партию можно начать', () => {
  const r = room();
  const a = r.addPlayer('Алиса');
  r.addBot(a.id);
  expect(r.start(a.id)).toMatchObject({ ok: true });
});

test('toJSON → fromJSON: места, токены, боты и состояние партии сохраняются', () => {
  const r = startedRoom();
  const p = currentId(r);
  r.handleAction(p, passFor(r, p));
  const copy = Room.fromJSON(JSON.parse(JSON.stringify(r.toJSON())));
  expect(copy.code).toBe(r.code);
  expect(copy.viewFor('p0')).toEqual(r.viewFor('p0'));
  expect(copy.seats().map((s) => s.name)).toEqual(r.seats().map((s) => s.name));
  const token = (r.toJSON() as { seats: { token: string }[] }).seats[1]!.token;
  expect(copy.resume(token)).toBe('p1');
  // после загрузки люди «не в сети», пока не переподключатся; отменить ход нельзя
  expect(copy.seats().every((s) => !s.connected)).toBe(true);
  expect(copy.canUndo(p)).toBe(false);
});
