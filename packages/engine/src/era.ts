import type { GameEvent, GameState } from './types';

// Эпоха закончена, когда колода пуста и ни у одного игрока не осталось карт
// в руке (RULES p.7 "Конец эпохи"). Полная реализация endEra (сброс жетонов
// уровня 1, подсчёт связей/ОП, переход к эпохе ж/д или конец партии) —
// Task 12.
export function isEraOver(state: GameState): boolean {
  return state.deck.length === 0 && state.players.every((p) => p.hand.length === 0);
}

export function endEra(_state: GameState): { state: GameState; events: GameEvent[] } {
  throw new Error('not implemented');
}
