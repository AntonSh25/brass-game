import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Room } from '../src/room';

// M6 (final-fix-brief.md): если `apply()` (движок, вызывается только после
// того, как `validate()` уже сочло действие легальным) всё-таки бросает
// исключение — например, внутренний баг движка — наружу должно уйти
// generic-сообщение «Некорректный ход» на русском, а не сырой текст
// исключения. Мокаем `apply` из `@brass/engine`, чтобы гарантированно вызвать
// этот путь (в реальной игре `apply` для легального хода не бросает — этот
// сценарий проверяет именно обёртку в Room.handleAction, а не движок).
// vi.mock — в отдельном файле, чтобы не влиять на остальные тесты room.test.ts,
// которым нужен настоящий apply().
vi.mock('@brass/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@brass/engine')>();
  return {
    ...actual,
    apply: () => {
      throw new Error('boom: internal engine invariant violated (English, not for players)');
    },
  };
});

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

test('handleAction: исключение из apply() не просачивается — generic «Некорректный ход», оригинал залогирован', () => {
  const r = new Room('AAAAA', 1);
  const a = r.addPlayer('Алиса');
  r.addPlayer('Боб');
  r.start(a.id);

  const state = r.viewFor(a.id)!;
  const currentId = state.turnOrder[state.turnIndex]!;
  const hand = r.viewFor(currentId)!.players.find((p) => p.id === currentId)!.hand!;

  const result = r.handleAction(currentId, { type: 'pass', card: hand[0]!.id });

  expect(result).toEqual({ ok: false, reason: 'Некорректный ход' });
  expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
  // оригинальный (английский, внутренний) текст исключения должен попасть в лог, а не игроку
  const loggedArgs = consoleErrorSpy.mock.calls[0]!.join(' ');
  expect(loggedArgs).toContain('boom: internal engine invariant violated');
});
