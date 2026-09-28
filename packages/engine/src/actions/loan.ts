import type { Action, GameEvent, GameState, PlayerId, ValidationResult } from '../types';
import { incomeLevel, maxPosForLevel } from '../data/tracks';

type LoanAction = Extract<Action, { type: 'loan' }>;

const LOAN_AMOUNT = 30;
const LOAN_STEPS = 3;

// RULES p.9 "Заём": +£30 из банка, шкала дохода отступает на 3 шага назад
// (не считается в spentThisRound — это не трата, а долг). Запрещено, если
// после займа уровень дохода упал бы ниже −10 (минимум шкалы).
export function validateLoan(state: GameState, player: PlayerId, _action: LoanAction): ValidationResult {
  const p = state.players.find((x) => x.id === player)!;
  const level = incomeLevel(p.incomePos);
  if (level - LOAN_STEPS < -10) {
    return { ok: false, reason: 'уровень дохода слишком низкий для займа' };
  }
  return { ok: true };
}

export function applyLoan(
  state: GameState,
  player: PlayerId,
  action: LoanAction,
): { state: GameState; events: GameEvent[] } {
  const p = state.players.find((x) => x.id === player)!;
  const level = incomeLevel(p.incomePos);
  const newIncomePos = maxPosForLevel(level - LOAN_STEPS);
  const newPlayers = state.players.map((x) =>
    x.id === player ? { ...x, money: x.money + LOAN_AMOUNT, incomePos: newIncomePos } : x,
  );
  const events: GameEvent[] = [{ type: 'action', player, action, text: `${player}: заём (+£30)` }];
  return { state: { ...state, players: newPlayers }, events };
}
