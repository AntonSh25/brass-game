import { expect, test } from 'vitest';
import { RoomRegistry } from '../src/rooms';

test('лимит комнат: сверх максимума create бросает понятную ошибку', () => {
  const r = new RoomRegistry(3);
  r.create();
  r.create();
  r.create();
  expect(() => r.create()).toThrow(/комнат/);
});
