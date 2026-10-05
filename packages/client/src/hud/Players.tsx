import type { PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { useTicker } from '../anim/hooks';
import { incomeLevelLabel } from './format';
import { PLAYER_COLOR_HEX } from '../theme/colors';

export interface PlayersProps {
  view: PlayerView;
  seats: SeatInfo[];
  /** Открыть планшет игрока (клик по строке игрока или «Мой планшет»). */
  onOpenMat?: (playerId: string) => void;
}

/** Число, плавно докручивающееся до нового значения (деньги, ОП). */
function Ticker({ value }: { value: number }): JSX.Element {
  return <>{useTicker(value)}</>;
}

/** HUD-панель «Игроки»: имя, цвет, деньги, доход, ОП, карты в руке, отметка текущего хода и офлайн. */
export function Players({ view, seats, onOpenMat }: PlayersProps): JSX.Element {
  const currentPlayerId = view.turnOrder[view.turnIndex];
  // Кто сделал последний ход: его карточка коротко вспыхивает. Ключ строки с
  // длиной журнала перемонтирует её на каждый новый ход и перезапускает CSS-анимацию.
  const lastActor = [...view.log].reverse().find((e) => e.type === 'action');
  const lastActorId = lastActor && lastActor.type === 'action' ? lastActor.player : null;

  return (
    <div className="hud-panel hud-players">
      <h3>Игроки</h3>
      <ul>
        {view.players.map((p) => {
          const seat = seats.find((s) => s.id === p.id);
          const isTurn = view.phase === 'playing' && p.id === currentPlayerId;
          const justActed = p.id === lastActorId;
          const className = [isTurn ? 'current-turn' : '', justActed ? 'just-acted' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <li
              key={justActed ? `${p.id}-${view.log.length}` : p.id}
              className={className || undefined}
            >
              <span
                className="swatch"
                style={{ background: seat ? PLAYER_COLOR_HEX[seat.color] : undefined }}
              />
              <span className="player-name">{seat?.name ?? p.id}</span>
              {isTurn && <span className="badge turn">ход</span>}
              {seat?.bot && <span className="badge bot">бот</span>}
              {seat && !seat.connected && <span className="badge">офлайн</span>}
              <span className="player-stats">
                <span>
                  £<Ticker value={p.money} />
                </span>
                <span>Доход {incomeLevelLabel(p.incomePos)}</span>
                <span>
                  ОП <Ticker value={p.vp} />
                </span>
                <span>Карт: {p.handCount}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {onOpenMat && (
        <button type="button" className="mat-open" onClick={() => onOpenMat(view.me)}>
          Мой планшет
        </button>
      )}
    </div>
  );
}
