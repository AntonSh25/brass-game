import type { GameEvent } from '@brass/engine';
import { describe, expect, test } from 'vitest';
import {
  cardLabel,
  eraLabel,
  incomeLevelLabel,
  industryShortLabel,
  logLineText,
  marketBuyPrice,
  romanNumeral,
} from '../src/hud/format';

describe('industryShortLabel', () => {
  test('сокращения по каждой отрасли', () => {
    expect(industryShortLabel('cotton')).toBe('Хлоп');
    expect(industryShortLabel('manufacturer')).toBe('Мануф');
    expect(industryShortLabel('pottery')).toBe('Керам');
    expect(industryShortLabel('coal')).toBe('Уголь');
    expect(industryShortLabel('iron')).toBe('Железо');
    expect(industryShortLabel('brewery')).toBe('Пиво');
  });
});

describe('romanNumeral', () => {
  test('уровни жетонов I..VIII', () => {
    expect(romanNumeral(1)).toBe('I');
    expect(romanNumeral(2)).toBe('II');
    expect(romanNumeral(3)).toBe('III');
    expect(romanNumeral(4)).toBe('IV');
    expect(romanNumeral(5)).toBe('V');
    expect(romanNumeral(6)).toBe('VI');
    expect(romanNumeral(7)).toBe('VII');
    expect(romanNumeral(8)).toBe('VIII');
  });
});

describe('cardLabel', () => {
  test('карта локации -> название города из LOCATIONS', () => {
    expect(cardLabel({ id: 'c0', kind: 'location', location: 'birmingham' })).toBe('Бирмингем');
  });

  test('карта одной отрасли -> капитализованное INDUSTRY_NAMES', () => {
    expect(cardLabel({ id: 'c1', kind: 'industry', industries: ['coal'] })).toBe('Угольная шахта');
  });

  test('комбинированная карта хлопок/мануфактура -> два названия через /', () => {
    expect(cardLabel({ id: 'c2', kind: 'industry', industries: ['cotton', 'manufacturer'] })).toBe(
      'Хлопковая фабрика / Мануфактура',
    );
  });

  test('джокеры подписаны отдельно', () => {
    expect(cardLabel({ id: 'wl0', kind: 'wild-location' })).toBe('Джокер: локация');
    expect(cardLabel({ id: 'wi0', kind: 'wild-industry' })).toBe('Джокер: отрасль');
  });
});

describe('marketBuyPrice', () => {
  test('уголь: полный рынок (14) — самая дешёвая цена 1', () => {
    expect(marketBuyPrice('coal', 14)).toBe(1);
  });

  test('уголь: пустой рынок (0) — цена emptyPrice=8', () => {
    expect(marketBuyPrice('coal', 0)).toBe(8);
  });

  test('железо: полный рынок (10) — самая дешёвая цена 1', () => {
    expect(marketBuyPrice('iron', 10)).toBe(1);
  });

  test('железо: пустой рынок (0) — цена emptyPrice=6', () => {
    expect(marketBuyPrice('iron', 0)).toBe(6);
  });
});

describe('incomeLevelLabel', () => {
  test('положительный уровень со знаком +', () => {
    expect(incomeLevelLabel(20)).toBe('+5');
  });

  test('нулевой уровень без знака', () => {
    expect(incomeLevelLabel(10)).toBe('0');
  });

  test('отрицательный уровень со знаком -', () => {
    expect(incomeLevelLabel(0)).toBe('-10');
  });
});

describe('eraLabel', () => {
  test('canal / rail', () => {
    expect(eraLabel('canal')).toBe('Эпоха каналов');
    expect(eraLabel('rail')).toBe('Эпоха железных дорог');
  });
});

describe('logLineText', () => {
  const nameOf = (id: string): string => (id === 'p0' ? 'Джеймс' : id);

  test('action: префикс id заменяется на имя, остальной текст сохраняется', () => {
    const event: GameEvent = {
      type: 'action',
      player: 'p0',
      action: { type: 'pass', card: 'c0' },
      text: 'p0: пропуск',
    };
    expect(logLineText(event, nameOf)).toBe('Джеймс: пропуск');
  });

  test('action: неожиданный формат текста возвращается как есть', () => {
    const event: GameEvent = {
      type: 'action',
      player: 'p0',
      action: { type: 'pass', card: 'c0' },
      text: 'что-то другое',
    };
    expect(logLineText(event, nameOf)).toBe('что-то другое');
  });

  test('income: положительный/отрицательный доход', () => {
    expect(logLineText({ type: 'income', player: 'p0', amount: 5 }, nameOf)).toBe(
      'Джеймс получает доход +5',
    );
    expect(logLineText({ type: 'income', player: 'p0', amount: -3 }, nameOf)).toBe(
      'Джеймс получает доход -3',
    );
  });

  test('tile-flipped / tile-removed используют название города слота', () => {
    expect(logLineText({ type: 'tile-flipped', slot: 'birmingham-0' }, nameOf)).toBe(
      'Жетон в «Бирмингем» опустел и перевёрнут',
    );
    expect(
      logLineText({ type: 'tile-removed', slot: 'birmingham-0', reason: 'shortfall' }, nameOf),
    ).toBe('Жетон в «Бирмингем» снят с поля из-за нехватки дохода');
  });

  test('round-end / era-end', () => {
    expect(
      logLineText({ type: 'round-end', era: 'canal', round: 3, turnOrder: ['p0'] }, nameOf),
    ).toBe('Раунд 3 завершён (Эпоха каналов)');
    expect(logLineText({ type: 'era-end', era: 'rail', vp: { p0: 5 } }, nameOf)).toBe(
      'Эпоха железных дорог завершена',
    );
  });

  test('game-end: победитель — первый в ranking', () => {
    expect(logLineText({ type: 'game-end', ranking: ['p0', 'p1'] }, nameOf)).toBe(
      'Игра завершена! Победитель: Джеймс',
    );
  });

  test('resource-moved', () => {
    expect(
      logLineText(
        { type: 'resource-moved', resource: 'coal', from: 'market', to: 'action', count: 2 },
        nameOf,
      ),
    ).toBe('Ресурс (уголь): market → action (2)');
  });
});
