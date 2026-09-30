import type { PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { incomeLevelLabel } from './format';
import { PLAYER_COLOR_HEX } from '../theme/colors';

export interface PlayersProps {
  view: PlayerView;
  seats: SeatInfo[];
}

/** HUD-панель «Игроки»: имя, цвет, деньги, доход, ОП, карты в руке, отметка текущего хода и офлайн. */
export function Players({ view, seats }: PlayersProps): JSX.Element {
  const currentPlayerId = view.turnOrder[view.turnIndex];

  return (
    <div className="hud-panel hud-players">
      <h3>Игроки</h3>
      <ul>
        {view.players.map((p) => {
          const seat = seats.find((s) => s.id === p.id);
          const isTurn = p.id === currentPlayerId;
          return (
            <li key={p.id} className={isTurn ? 'current-turn' : undefined}>
              <span
                className="swatch"
                style={{ background: seat ? PLAYER_COLOR_HEX[seat.color] : undefined }}
              />
              <span className="player-name">{seat?.name ?? p.id}</span>
              {isTurn && <span className="badge turn">ход</span>}
              {seat && !seat.connected && <span className="badge">офлайн</span>}
              <span className="player-stats">
                <span>£{p.money}</span>
                <span>Доход {incomeLevelLabel(p.incomePos)}</span>
                <span>ОП {p.vp}</span>
                <span>Карт: {p.handCount}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
