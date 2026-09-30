import { expect, test } from 'vitest';
import { classifyError, DISPLACED_REASON, resolveInitialSession, shouldAutoResume } from '../src/net/sessionPolicy';

test('shouldAutoResume: вытеснённая вкладка — никогда не резюмирует', () => {
  expect(shouldAutoResume({ displaced: true, hasToken: true, room: 'AAAAA' })).toBe(false);
});

test('shouldAutoResume: нет комнаты — не резюмирует', () => {
  expect(shouldAutoResume({ displaced: false, hasToken: true, room: undefined })).toBe(false);
});

test('shouldAutoResume: нет токена — не резюмирует', () => {
  expect(shouldAutoResume({ displaced: false, hasToken: false, room: 'AAAAA' })).toBe(false);
});

test('shouldAutoResume: комната + токен + не вытеснена — резюмирует', () => {
  expect(shouldAutoResume({ displaced: false, hasToken: true, room: 'AAAAA' })).toBe(true);
});

test('classifyError: причина вытеснения — displaced, независимо от pendingResume', () => {
  expect(classifyError(DISPLACED_REASON, false)).toBe('displaced');
  expect(classifyError(DISPLACED_REASON, true)).toBe('displaced');
});

test('classifyError: прочая причина при ожидании ответа на resume — failed-resume', () => {
  expect(classifyError('неверный токен', true)).toBe('failed-resume');
  expect(classifyError('комната не найдена', true)).toBe('failed-resume');
});

test('classifyError: прочая причина без ожидания resume — other', () => {
  expect(classifyError('этот цвет уже занят', false)).toBe('other');
  expect(classifyError('вы не в комнате', false)).toBe('other');
});

// resolveInitialSession — решение о загрузке вкладки (C1+I2, final-fix-brief.md):
// сессия из sessionStorage ЭТОЙ вкладки всегда важнее ?room= из URL.
test('resolveInitialSession: есть сохранённая сессия — используем её (room+token), URL игнорируем', () => {
  expect(
    resolveInitialSession({
      session: { room: 'AAAAA', token: 'tok-a' },
      urlRoom: 'BBBBB', // ссылка-приглашение в другую комнату, открытая в этой же вкладке
    }),
  ).toEqual({ room: 'AAAAA', token: 'tok-a' });
});

test('resolveInitialSession: сессии нет, но есть ?room= — берём комнату из URL без токена (не резюме)', () => {
  expect(resolveInitialSession({ session: null, urlRoom: 'CCCCC' })).toEqual({
    room: 'CCCCC',
    token: undefined,
  });
});

test('resolveInitialSession: ни сессии, ни ?room= — пусто', () => {
  expect(resolveInitialSession({ session: null, urlRoom: undefined })).toEqual({
    room: undefined,
    token: undefined,
  });
});

test('resolveInitialSession: сессия есть, URL пуст — используем сессию (переживает F5 без ?room= в адресе)', () => {
  expect(resolveInitialSession({ session: { room: 'DDDDD', token: 'tok-d' }, urlRoom: undefined })).toEqual({
    room: 'DDDDD',
    token: 'tok-d',
  });
});
