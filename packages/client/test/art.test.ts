import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGame, TILES } from '@brass/engine';
import type { Card, Industry } from '@brass/engine';
import { expect, test } from 'vitest';
import { CARD_BACK, cardArt, linkArt, tileArt } from '../src/art/art';
import { PLAYER_COLORS } from '../src/theme/colors';

const PUBLIC = resolve(__dirname, '../public');

function exists(url: string): boolean {
  return existsSync(resolve(PUBLIC, url.replace(/^\//, '')));
}

test('для каждого жетона каждого цвета есть лицо и оборот (Review Focus 2)', () => {
  const missing: string[] = [];
  for (const color of PLAYER_COLORS) {
    for (const industry of Object.keys(TILES) as Industry[]) {
      for (const def of TILES[industry]) {
        for (const side of ['front', 'back'] as const) {
          const url = tileArt(color, industry, def.level, side);
          if (!exists(url)) missing.push(url);
        }
      }
    }
  }
  expect(missing).toEqual([]);
});

test('для каждой карты колоды на 4 игроков и обоих джокеров есть картинка', () => {
  const state = createGame(['a', 'b', 'c', 'd'], 1);
  const cards: Card[] = [
    ...state.deck,
    ...state.discard,
    ...state.players.flatMap((p) => p.hand),
    ...state.wildLocations,
    ...state.wildIndustries,
  ];
  const missing = [...new Set(cards.map(cardArt))].filter((url) => !exists(url));
  expect(missing).toEqual([]);
  expect(exists(CARD_BACK)).toBe(true);
});

test('связи: канал и ж/д каждого цвета', () => {
  for (const color of PLAYER_COLORS) {
    expect(exists(linkArt(color, 'canal'))).toBe(true);
    expect(exists(linkArt(color, 'rail'))).toBe(true);
  }
});
