import type { Card, GameState, Industry, LinkId, PlacedTile, PlayerId, PlayerState, SlotId } from '../src/types';
import { createGame } from '../src/setup';

/** Рекурсивно замораживает объект (и всё, что в нём) и возвращает его же. */
export function deepFreeze<T>(x: T): T {
  if (x !== null && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const key of Object.getOwnPropertyNames(x as object)) {
      const value = (x as Record<string, unknown>)[key];
      if (value !== null && typeof value === 'object') deepFreeze(value);
    }
  }
  return x;
}

/** Свежая партия на n игроков (id p0..p{n-1}) с детерминированным seed. */
export function game(n = 2, seed = 1): GameState {
  const ids: PlayerId[] = Array.from({ length: n }, (_, i) => `p${i}`);
  return createGame(ids, seed);
}

/** Новое состояние с заменённой рукой игрока `player`. Не мутирует state. */
export function withHand(state: GameState, player: PlayerId, cards: Card[]): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === player ? { ...p, hand: cards } : p)),
  };
}

/** Новое состояние с жетоном `tile` в слоте `slot`; владелец жетона получает hasBuiltOrLinked = true. */
export function withTile(state: GameState, slot: SlotId, tile: PlacedTile): GameState {
  return {
    ...state,
    tiles: { ...state.tiles, [slot]: tile },
    players: state.players.map((p) => (p.id === tile.owner ? { ...p, hasBuiltOrLinked: true } : p)),
  };
}

/** Новое состояние со связью `link`, принадлежащей `owner`; owner получает hasBuiltOrLinked = true. */
export function withLink(state: GameState, link: LinkId, owner: PlayerId): GameState {
  return {
    ...state,
    links: { ...state.links, [link]: owner },
    players: state.players.map((p) => (p.id === owner ? { ...p, hasBuiltOrLinked: true } : p)),
  };
}

/** Новое состояние с точечным патчем игрока `id`. */
export function patchPlayer(state: GameState, id: PlayerId, patch: Partial<PlayerState>): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === id ? { ...p, ...patch } : p)),
  };
}

let cardCounter = 0;

/** Тестовая карта с уникальным id t0, t1, ... */
export function card(kind: Card['kind'], value?: string | Industry[]): Card {
  const id = `t${cardCounter++}`;
  switch (kind) {
    case 'location':
      return { id, kind, location: value as string };
    case 'industry':
      return { id, kind, industries: (value as Industry[] | undefined) ?? [] };
    case 'wild-location':
      return { id, kind };
    case 'wild-industry':
      return { id, kind };
    default: {
      const _exhaustive: never = kind;
      throw new Error(`неизвестный тип карты: ${String(_exhaustive)}`);
    }
  }
}
