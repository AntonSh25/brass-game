import type { GameState, PlayerId, PlayerView } from './types';

// Строит представление состояния для игрока `me`: скрывает колоду (deck),
// rng и чужие руки (hand других игроков заменяется на null, но handCount
// остаётся видимым всем). Ключи deck и rng не просто undefined — их вообще
// нет в возвращаемом объекте (используется деструктуризация, а не удаление
// после присваивания undefined).
//
// R6 (final fix wave): первые state.hiddenDiscardCount карт state.discard —
// положенные лицом вниз при подготовке личной области (RULES p.5 шаг 9) —
// по-настоящему скрытая информация, неизвестная НИКОМУ (не только другим
// игрокам, но и владельцу стопки — см. комментарий у GameState.hiddenDiscardCount
// в types.ts), поэтому вырезаются из discard одинаково для всех `me`.
export function viewFor(state: GameState, me: PlayerId): PlayerView {
  const { deck, players, rng, discard, hiddenDiscardCount, ...rest } = state;
  return {
    ...rest,
    discard: discard.slice(hiddenDiscardCount),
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
