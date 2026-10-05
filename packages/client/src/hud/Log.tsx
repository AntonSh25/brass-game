import type { GameEvent, PlayerId } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { logLineText } from './format';

export interface LogProps {
  log: GameEvent[];
  seats: SeatInfo[];
}

const LOG_DISPLAY_LIMIT = 30;

/** Типы событий, значимые для игрока в журнале — служебные ('resource-moved', 'tile-flipped', 'income')
 * уже отражены в тексте самого действия ('action') и не дублируются здесь, чтобы не захламлять список. */
const VISIBLE_EVENT_TYPES: ReadonlySet<GameEvent['type']> = new Set([
  'action',
  'tile-removed',
  'round-end',
  'era-end',
  'game-end',
]);

/** Последние 30 значимых записей журнала, свежие первыми. */
export function visibleLog(log: GameEvent[]): GameEvent[] {
  return log
    .filter((e) => VISIBLE_EVENT_TYPES.has(e.type))
    .slice(-LOG_DISPLAY_LIMIT)
    .reverse();
}

/** HUD-панель «Журнал»: последние 30 значимых записей (действия, конец раунда/эпохи/партии), свежие сверху. */
export function Log({ log, seats }: LogProps): JSX.Element {
  const nameOf = (id: PlayerId): string => seats.find((s) => s.id === id)?.name ?? id;
  const visible = visibleLog(log);

  return (
    <div className="hud-panel hud-log">
      <h3>Журнал</h3>
      <ul>
        {visible.map((event, i) => (
          <li key={log.length - i}>{logLineText(event, nameOf)}</li>
        ))}
      </ul>
    </div>
  );
}
