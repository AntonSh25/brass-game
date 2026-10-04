import { expect, test } from 'vitest';
import { apply } from '../src/engine';
import type { GameState, MerchantSlotState, PlacedTile } from '../src/types';
import { card, game, withHand, withLink, withTile } from './helpers';

const RAW = /\b(cotton|manufacturer|pottery|coal|iron|brewery|oxford|birmingham)\b/;

function actionText(events: { type: string; text?: string }[]): string {
  return events.find((e) => e.type === 'action')!.text!;
}

test('текст развития — русские названия отраслей', () => {
  let s = game(2);
  const p = s.turnOrder[0]!;
  const c = card('location', 'birmingham');
  s = withHand(s, p, [c]);
  const { events } = apply(s, p, { type: 'develop', card: c.id, industries: ['cotton', 'cotton'], iron: [{ kind: 'market' }, { kind: 'market' }] });
  const text = actionText(events);
  expect(text).not.toMatch(RAW);
  expect(text).toMatch(/хлоп/i);
});

test('текст продажи — отрасль, локация и торговец по-русски', () => {
  let s = game(2);
  const p = s.turnOrder[0]!;
  const tile: PlacedTile = { owner: p, industry: 'cotton', level: 1, flipped: false, resources: 0 };
  s = withTile(s, 'birmingham-0', tile);
  s = withTile(s, 'stone-0', { owner: p, industry: 'brewery', level: 1, flipped: false, resources: 1 });
  s = withLink(s, 'birmingham--oxford', p);
  const slot: MerchantSlotState = { tile: { accepts: ['cotton'], minPlayers: 2 }, beer: false };
  s = { ...s, merchants: { ...s.merchants, oxford: [slot] } } as GameState;
  const c = card('industry', ['cotton']);
  s = withHand(s, p, [c]);
  const { events } = apply(s, p, {
    type: 'sell',
    card: c.id,
    sales: [{ slot: 'birmingham-0', merchant: 'oxford', merchantIndex: 0, beer: [{ kind: 'tile', slot: 'stone-0' }] }],
  });
  const text = actionText(events);
  expect(text).not.toMatch(RAW);
  expect(text).toMatch(/хлоп/i);
  expect(text).toMatch(/Бирмингем/);
  expect(text).toMatch(/Оксфорд/);
});
