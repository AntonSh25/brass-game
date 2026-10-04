import { incomeLevel } from '@brass/engine';
import type { Era, GameEvent, PlayerId, PlayerView } from '@brass/engine';
import { rankPlayers } from './actions';

// Итог партии: строки таблицы и конец эпохи — чистые функции над `view`
// (test/finalScore.test.ts), без React.

export interface FinalRow {
  place: number;
  playerId: PlayerId;
  vp: number;
  canalVp: number;
  railVp: number;
  income: number;
  money: number;
}

function eraVp(log: GameEvent[], era: Era, player: PlayerId): number {
  let total = 0;
  for (const e of log) if (e.type === 'era-end' && e.era === era) total += e.vp[player] ?? 0;
  return total;
}

/** Строки итоговой таблицы по местам (порядок — `rankPlayers`: ОП, доход, деньги). */
export function finalRows(view: PlayerView): FinalRow[] {
  return rankPlayers(view).map((playerId, i) => {
    const p = view.players.find((x) => x.id === playerId)!;
    return {
      place: i + 1,
      playerId,
      vp: p.vp,
      canalVp: eraVp(view.log, 'canal', playerId),
      railVp: eraVp(view.log, 'rail', playerId),
      income: incomeLevel(p.incomePos),
      money: p.money,
    };
  });
}

/** Последнее событие конца эпохи в журнале (`index` — позиция, чтобы показать тост один раз), или `null`. */
export function lastEraEnd(log: GameEvent[]): { index: number; era: Era; vp: Record<PlayerId, number> } | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.type === 'era-end') return { index: i, era: e.era, vp: e.vp };
  }
  return null;
}
