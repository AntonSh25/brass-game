import type { Action, GameEvent, GameState, PlayerId, ValidationResult } from '../types';

type ScoutAction = Extract<Action, { type: 'scout' }>;

// RULES p.9 "Разведка": сбрасывает 3 карты (обычные проверки — в engine.ts,
// включая "3 разные карты"), берёт из отдельных стопок джокер-локацию и
// джокер-предприятие. Запрещено, если в руке уже есть джокер (после
// разведки в руке появятся сразу два — правило избыточных джокеров) или
// если хотя бы одна из стопок джокеров пуста.
export function validateScout(state: GameState, player: PlayerId, _action: ScoutAction): ValidationResult {
  const p = state.players.find((x) => x.id === player)!;
  const hasWild = p.hand.some((c) => c.kind === 'wild-location' || c.kind === 'wild-industry');
  if (hasWild) return { ok: false, reason: 'в руке уже есть карта-джокер' };
  if (state.wildLocations.length === 0 || state.wildIndustries.length === 0) {
    return { ok: false, reason: 'стопка джокеров пуста' };
  }
  return { ok: true };
}

export function applyScout(
  state: GameState,
  player: PlayerId,
  action: ScoutAction,
): { state: GameState; events: GameEvent[] } {
  const wl = state.wildLocations[0]!;
  const wi = state.wildIndustries[0]!;
  const newPlayers = state.players.map((x) => (x.id === player ? { ...x, hand: [...x.hand, wl, wi] } : x));
  const events: GameEvent[] = [{ type: 'action', player, action, text: `${player}: разведка` }];
  return {
    state: {
      ...state,
      players: newPlayers,
      wildLocations: state.wildLocations.slice(1),
      wildIndustries: state.wildIndustries.slice(1),
    },
    events,
  };
}
