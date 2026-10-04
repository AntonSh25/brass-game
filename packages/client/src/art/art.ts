import type { Card, Era, Industry } from '@brass/engine';
import type { PlayerColor } from '@brass/server/src/protocol';

// Пути к оригинальному арту, нарезанному tools/slice-assets/slice.py в
// public/art. Единственное место, знающее раскладку файлов; test/art.test.ts
// проверяет, что для каждого жетона/карты/связи файл действительно есть.

const BASE = '/art';

export function tileArt(color: PlayerColor, industry: Industry, level: number, side: 'front' | 'back'): string {
  return `${BASE}/tiles/${color}/${industry}-${level}-${side}.webp`;
}

/** Связь эпохи каналов — баржа, эпохи ж/д — паровоз. */
export function linkArt(color: PlayerColor, era: Era): string {
  return `${BASE}/links/${color}-${era}.webp`;
}

export function cardArt(card: Card): string {
  switch (card.kind) {
    case 'location':
      return `${BASE}/cards/loc-${card.location}.webp`;
    case 'industry':
      return `${BASE}/cards/ind-${card.industries.join('+')}.webp`;
    case 'wild-location':
      return `${BASE}/cards/wild-location.webp`;
    case 'wild-industry':
      return `${BASE}/cards/wild-industry.webp`;
  }
}

export const CARD_BACK = `${BASE}/cards/back.webp`;
