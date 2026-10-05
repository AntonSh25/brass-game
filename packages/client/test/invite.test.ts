import { expect, test } from 'vitest';
import { inviteLink } from '../src/lobby/invite';

test('без ключа — просто ссылка на комнату', () => {
  expect(inviteLink('http://localhost:5173', 'ABCDE', '')).toBe('http://localhost:5173?room=ABCDE');
});

test('с ключом доступа (cookie brass_invite) — ключ в ссылке', () => {
  expect(inviteLink('https://x.trycloudflare.com', 'ABCDE', 'other=1; brass_invite=k3y')).toBe(
    'https://x.trycloudflare.com?room=ABCDE&key=k3y',
  );
});
