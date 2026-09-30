import type { PlayerView } from '@brass/engine';
import { cardLabel } from './format';

export interface HandProps {
  view: PlayerView;
}

const FAN_STEP_DEG = 6;
const FAN_ARC_RAISE_PX = 10;

/** HUD-панель «Рука»: карты текущего игрока веером внизу по центру; джокеры выделены отдельным стилем. */
export function Hand({ view }: HandProps): JSX.Element {
  const me = view.players.find((p) => p.id === view.me);
  const hand = me?.hand ?? [];
  const mid = (hand.length - 1) / 2;

  return (
    <div className="hud-panel hud-hand">
      {hand.map((card, i) => {
        const offset = i - mid;
        const isWild = card.kind === 'wild-location' || card.kind === 'wild-industry';
        return (
          <div
            key={card.id}
            className={isWild ? 'hand-card wild' : 'hand-card'}
            style={{
              transform: `rotate(${offset * FAN_STEP_DEG}deg) translateY(${Math.abs(offset) * FAN_ARC_RAISE_PX}px)`,
            }}
          >
            {cardLabel(card)}
          </div>
        );
      })}
    </div>
  );
}
