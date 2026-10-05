import type { Card, Era, Industry, SellableIndustry } from '@brass/engine';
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

/** Плитка торговца по принимаемым товарам: один товар, все три или пустая (ничего не покупает). */
export function merchantArt(accepts: readonly SellableIndustry[]): string {
  if (accepts.length === 0) return `${BASE}/merchants/merchant-empty.webp`;
  if (accepts.length > 1) return `${BASE}/merchants/merchant-all.webp`;
  return `${BASE}/merchants/merchant-${accepts[0]}.webp`;
}

/** Бочка пива у торговца (бонус за продажу с его пивом). */
export const MERCHANT_BEER = `${BASE}/merchants/beer.webp`;

/** Жетон-портрет игрока (шкала порядка хода) — по цвету игрока. */
export function portraitArt(color: PlayerColor): string {
  return `${BASE}/portraits/${color}.webp`;
}
