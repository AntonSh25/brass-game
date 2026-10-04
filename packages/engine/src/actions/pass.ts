import type { Action, GameEvent, GameState, PlayerId, ValidationResult } from '../types';

type PassAction = Extract<Action, { type: 'pass' }>;

// RULES p.9 "Пропуск": не требует ничего кроме сброса одной карты — общие
// проверки (фаза, ход, карта в руке) выполняет engine.ts, у pass нет
// дополнительных ограничений.
export function validatePass(_state: GameState, _player: PlayerId, _action: PassAction): ValidationResult {
  return { ok: true };
}

export function applyPass(
  state: GameState,
  player: PlayerId,
  action: PassAction,
): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [{ type: 'action', player, action, text: `${player}: пропуск` }];
  return { state, events };
}
