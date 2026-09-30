import { expect, test } from 'vitest';
import { classifyError, DISPLACED_REASON, shouldAutoResume } from '../src/net/sessionPolicy';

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
