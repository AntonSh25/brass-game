import type { Action, CardId, GameEvent, GameState, PlayerId, ValidationResult } from './types';
import { validatePass, applyPass } from './actions/pass';
import { validateLoan, applyLoan } from './actions/loan';
import { validateScout, applyScout } from './actions/scout';
import { validateBuild, applyBuild } from './actions/build';
import { validateNetwork, applyNetwork } from './actions/network';
import { validateDevelop, applyDevelop } from './actions/develop';
import { discardCards, afterAction } from './turn';

const NOT_IMPLEMENTED = 'Действие ещё не реализовано';

function cardIdsOf(action: Action): CardId[] {
  return action.type === 'scout' ? [...action.cards] : [action.card];
}

/**
 * Общие проверки для всех действий (RULES p.6 "Ход игрока"): фаза playing,
 * сейчас ход именно `player`, все указанные карты действительно в его руке,
 * а для scout — три РАЗНЫЕ карты (иначе передать 3 раза одну и ту же карту).
 * Затем — специфичная для действия проверка validateX.
 */
export function validate(state: GameState, player: PlayerId, action: Action): ValidationResult {
  if (state.phase !== 'playing') {
    return { ok: false, reason: 'игра уже завершена' };
  }
  if (state.turnOrder[state.turnIndex] !== player) {
    return { ok: false, reason: 'сейчас не ваш ход' };
  }
  const p = state.players.find((x) => x.id === player);
  if (!p) return { ok: false, reason: 'игрок не найден' };

  const ids = cardIdsOf(action);
  if (action.type === 'scout' && new Set(ids).size !== 3) {
    return { ok: false, reason: 'для разведки нужны 3 разные карты' };
  }
  for (const id of ids) {
    if (!p.hand.some((c) => c.id === id)) {
      return { ok: false, reason: `карта ${id} не в руке` };
    }
  }

  switch (action.type) {
    case 'pass':
      return validatePass(state, player, action);
    case 'loan':
      return validateLoan(state, player, action);
    case 'scout':
      return validateScout(state, player, action);
    case 'build':
      return validateBuild(state, player, action);
    case 'network':
      return validateNetwork(state, player, action);
    case 'develop':
      return validateDevelop(state, player, action);
    case 'sell':
      return { ok: false, reason: NOT_IMPLEMENTED };
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

/**
 * validate → applyX → discardCards(картa(ы) действия) → afterAction; все
 * события (включая итоговое {type:'action', ...}) возвращаются и дописываются
 * в state.log ровно один раз, в конце.
 */
export function apply(state: GameState, player: PlayerId, action: Action): { state: GameState; events: GameEvent[] } {
  const result = validate(state, player, action);
  if (!result.ok) throw new Error(result.reason);

  let cur = state;
  let events: GameEvent[];

  switch (action.type) {
    case 'pass': {
      const r = applyPass(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'loan': {
      const r = applyLoan(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'scout': {
      const r = applyScout(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'build': {
      const r = applyBuild(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'network': {
      const r = applyNetwork(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'develop': {
      const r = applyDevelop(cur, player, action);
      cur = r.state;
      events = r.events;
      break;
    }
    case 'sell':
      // validate() уже вернул ok:false для sell, так что apply() сюда не
      // доходит; ветка нужна только чтобы default ниже был исчерпывающим.
      throw new Error(NOT_IMPLEMENTED);
    default: {
      const _exhaustive: never = action;
      throw new Error(NOT_IMPLEMENTED);
    }
  }

  cur = discardCards(cur, player, cardIdsOf(action));

  const after = afterAction(cur);
  cur = after.state;
  events = [...events, ...after.events];

  cur = { ...cur, log: [...cur.log, ...events] };

  return { state: cur, events };
}
