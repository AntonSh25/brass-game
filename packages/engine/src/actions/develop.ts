import type { Action, GameEvent, GameState, Industry, PlayerId, ValidationResult } from '../types';
import { INDUSTRY_NAMES, tileDef } from '../data/industries';
import { consumeIron, validateIron } from '../resources';
import { spend } from '../turn';

type DevelopAction = Extract<Action, { type: 'develop' }>;

// RULES p.11 "МОДЕРНИЗАЦИЯ": уберите в коробку 1 или 2 жетона предприятий со
// своего планшета игрока (каждый — самого низкого уровня своего типа;
// можно убрать 2 жетона одной отрасли подряд — тогда второй снимается уже
// после первого, т.е. это следующий по стеку жетон); потратьте 1 железо за
// каждый убранный жетон. Жетоны с символом лампочки (canDevelop=false)
// убрать нельзя, пока не будут убраны обычным строительством/продажей —
// модернизация их не берёт.

export function validateDevelop(state: GameState, player: PlayerId, action: DevelopAction): ValidationResult {
  if (action.industries.length !== 1 && action.industries.length !== 2) {
    return { ok: false, reason: 'нужно указать 1 или 2 отрасли для модернизации' };
  }
  const p = state.players.find((x) => x.id === player)!;

  // Симулируем последовательное снятие жетонов: второе развитие той же
  // отрасли проверяется уже по обновлённому стеку (после первого снятия).
  let matStack = p.matStack;
  for (const industry of action.industries) {
    const stack = matStack[industry];
    const level = stack[0];
    if (level === undefined) {
      return { ok: false, reason: `у вас не осталось жетонов отрасли «${INDUSTRY_NAMES[industry]}»` };
    }
    const def = tileDef(industry, level);
    if (!def.canDevelop) {
      return { ok: false, reason: `жетон отрасли «${INDUSTRY_NAMES[industry]}» нельзя развить (символ лампочки)` };
    }
    matStack = { ...matStack, [industry]: stack.slice(1) };
  }

  const ironCheck = validateIron(state, action.iron, action.industries.length);
  if (!ironCheck.ok) return ironCheck;

  const ironCost = consumeIron(state, action.iron).cost;
  if (p.money < ironCost) {
    return { ok: false, reason: 'не хватает денег для покупки железа' };
  }

  return { ok: true };
}

export function applyDevelop(
  state: GameState,
  player: PlayerId,
  action: DevelopAction,
): { state: GameState; events: GameEvent[] } {
  const p = state.players.find((x) => x.id === player)!;

  let cur = state;
  const events: GameEvent[] = [];

  const ironR = consumeIron(cur, action.iron);
  cur = ironR.state;
  events.push(...ironR.events);

  cur = spend(cur, player, ironR.cost);

  let matStack: Record<Industry, number[]> = p.matStack;
  for (const industry of action.industries) {
    matStack = { ...matStack, [industry]: matStack[industry].slice(1) };
  }
  cur = { ...cur, players: cur.players.map((x) => (x.id === player ? { ...x, matStack } : x)) };

  const actionEvent: GameEvent = {
    type: 'action',
    player,
    action,
    text: `${player}: модернизирует (${action.industries.map((i) => INDUSTRY_NAMES[i]).join(', ')})`,
  };

  return { state: cur, events: [actionEvent, ...events] };
}
