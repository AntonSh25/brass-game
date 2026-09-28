import type { GameState, PlayerId, PlayerView } from './types';

// Строит представление состояния для игрока `me`: скрывает колоду (deck),
// rng и чужие руки (hand других игроков заменяется на null, но handCount
// остаётся видимым всем). Ключи deck и rng не просто undefined — их вообще
// нет в возвращаемом объекте (используется деструктуризация, а не удаление
// после присваивания undefined).
export function viewFor(state: GameState, me: PlayerId): PlayerView {
  const { deck, players, rng, ...rest } = state;
  return {
    ...rest,
    me,
    deckCount: deck.length,
    players: players.map((p) => {
      const { hand, ...playerRest } = p;
      return {
        ...playerRest,
        hand: p.id === me ? hand : null,
        handCount: hand.length,
      };
    }),
  };
}
