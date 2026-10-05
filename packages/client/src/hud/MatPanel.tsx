import { INDUSTRY_NAMES, type PlayerId, type PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { tileArt } from '../art/art';
import { romanNumeral } from './format';
import { matRows } from './mat';

export interface MatPanelProps {
  view: PlayerView;
  seats: SeatInfo[];
  playerId: PlayerId;
  onClose: () => void;
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

function costText(cost: { money: number; coal: number; iron: number }): string {
  const parts = [`£${cost.money}`];
  if (cost.coal) parts.push(`уголь ${cost.coal}`);
  if (cost.iron) parts.push(`железо ${cost.iron}`);
  return parts.join(', ');
}

/**
 * Планшет игрока: по каждой отрасли — следующий жетон (лицо и оборот: на
 * обороте ОП, доход и ОП за связи), его цена и оставшиеся уровни. Жетон,
 * который нельзя строить в текущую эпоху, приглушён.
 */
export function MatPanel({ view, seats, playerId, onClose }: MatPanelProps): JSX.Element | null {
  const player = view.players.find((p) => p.id === playerId);
  const seat = seats.find((s) => s.id === playerId);
  if (!player || !seat) return null;
  const rows = matRows(player.matStack, view.era);
  const title = playerId === view.me ? 'Мой планшет' : `Планшет: ${seat.name}`;

  return (
    <div className="hud-panel hud-mat" role="dialog" aria-label={title}>
      <div className="mat-head">
        <h3>{title}</h3>
        <button type="button" className="quiet" onClick={onClose} aria-label="Закрыть планшет">
          Закрыть
        </button>
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.industry} className={row.buildableNow ? undefined : 'unavailable'}>
            <div className="mat-tiles">
              {row.next === null ? (
                <span className="mat-empty">—</span>
              ) : (
                <>
                  <img src={tileArt(seat.color, row.industry, row.next, 'front')} alt="" />
                  <img src={tileArt(seat.color, row.industry, row.next, 'back')} alt="" />
                </>
              )}
            </div>
            <div className="mat-info">
              <strong>{capitalize(INDUSTRY_NAMES[row.industry])}</strong>
              {row.next === null ? (
                <span>Жетоны кончились</span>
              ) : (
                <>
                  <span>
                    Следующий: {romanNumeral(row.next)} — {row.cost && costText(row.cost)}
                  </span>
                  {!row.buildableNow && <span className="mat-note">В эту эпоху не строится</span>}
                  <span className="mat-levels">Осталось: {row.levels.map(romanNumeral).join(' ')}</span>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
