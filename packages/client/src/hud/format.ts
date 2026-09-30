import {
  coalBuyCost,
  INDUSTRY_NAMES,
  incomeLevel,
  ironBuyCost,
  LOCATIONS,
  locationOf,
  type Card,
  type Era,
  type GameEvent,
  type Industry,
  type PlayerId,
  type SlotId,
} from '@brass/engine';

// Чистая логика форматирования HUD/3D-надписей на русском — вынесена из
// компонентов (Players/Markets/Log/Hand, table/pieces.tsx), чтобы покрыть
// тестами без рендеринга React/Three.js (см. test/format.test.ts).

/** Сокращение отрасли для надписи на 3D-жетоне предприятия. */
const INDUSTRY_SHORT: Record<Industry, string> = {
  cotton: 'Хлоп',
  manufacturer: 'Мануф',
  pottery: 'Керам',
  coal: 'Уголь',
  iron: 'Железо',
  brewery: 'Пиво',
};

export function industryShortLabel(industry: Industry): string {
  return INDUSTRY_SHORT[industry];
}

const ROMAN_TABLE: readonly (readonly [number, string])[] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** Римская цифра уровня жетона (I..VIII в этой игре). Для n<=0 — просто арабское число (не должно встречаться). */
export function romanNumeral(n: number): string {
  if (n <= 0 || !Number.isFinite(n)) return String(n);
  let rem = Math.floor(n);
  let out = '';
  for (const [value, sym] of ROMAN_TABLE) {
    while (rem >= value) {
      out += sym;
      rem -= value;
    }
  }
  return out;
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Русская подпись карты руки: название города для карт локаций, название отрасли/отраслей для карт индустрий. */
export function cardLabel(card: Card): string {
  switch (card.kind) {
    case 'location': {
      const loc = LOCATIONS.find((l) => l.id === card.location);
      return loc ? loc.name : card.location;
    }
    case 'industry':
      return card.industries.map((i) => capitalize(INDUSTRY_NAMES[i])).join(' / ');
    case 'wild-location':
      return 'Джокер: локация';
    case 'wild-industry':
      return 'Джокер: отрасль';
    default: {
      const _exhaustive: never = card;
      return _exhaustive;
    }
  }
}

/** Цена покупки одной единицы ресурса при текущем состоянии рынка. */
export function marketBuyPrice(kind: 'coal' | 'iron', market: number): number {
  return kind === 'coal' ? coalBuyCost(market, 1) : ironBuyCost(market, 1);
}

/** Уровень дохода игрока в виде подписи со знаком («+3», «0», «-2»). */
export function incomeLevelLabel(pos: number): string {
  const level = incomeLevel(pos);
  return level > 0 ? `+${level}` : `${level}`;
}

export function eraLabel(era: Era): string {
  return era === 'canal' ? 'Эпоха каналов' : 'Эпоха железных дорог';
}

const RESOURCE_LABEL: Record<'coal' | 'iron' | 'beer', string> = {
  coal: 'уголь',
  iron: 'железо',
  beer: 'пиво',
};

function locationName(slot: SlotId): string {
  try {
    const locId = locationOf(slot);
    return LOCATIONS.find((l) => l.id === locId)?.name ?? locId;
  } catch {
    return slot;
  }
}

/**
 * Строка журнала для одного события партии. `nameOf` резолвит PlayerId в
 * отображаемое имя (из SeatInfo) — событию известен только id игрока.
 * `action.text`, уже собранный движком, тоже начинается с `${player}: ` —
 * этот префикс заменяется на читаемое имя, а не отбрасывается весь текст,
 * чтобы не дублировать локализацию каждого типа действия здесь.
 */
export function logLineText(event: GameEvent, nameOf: (id: PlayerId) => string): string {
  switch (event.type) {
    case 'action': {
      const prefix = `${event.player}:`;
      if (event.text.startsWith(prefix)) {
        return `${nameOf(event.player)}:${event.text.slice(prefix.length)}`;
      }
      return event.text;
    }
    case 'resource-moved':
      return `Ресурс (${RESOURCE_LABEL[event.resource]}): ${event.from} → ${event.to} (${event.count})`;
    case 'tile-flipped':
      return `Жетон в «${locationName(event.slot)}» опустел и перевёрнут`;
    case 'tile-removed':
      return `Жетон в «${locationName(event.slot)}» снят с поля из-за нехватки дохода`;
    case 'income':
      return `${nameOf(event.player)} получает доход ${event.amount >= 0 ? '+' : ''}${event.amount}`;
    case 'round-end':
      return `Раунд ${event.round} завершён (${eraLabel(event.era)})`;
    case 'era-end':
      return `${eraLabel(event.era)} завершена`;
    case 'game-end': {
      const winner = event.ranking[0];
      return winner ? `Игра завершена! Победитель: ${nameOf(winner)}` : 'Игра завершена!';
    }
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}
