import type { CardId, PlayerView } from '@brass/engine';
import { cardArt } from '../art/art';
import { cardLabel } from './format';

export interface HandProps {
  view: PlayerView;
  /** Выбранные карты (ход кликом): поднимаются над веером. */
  selected?: CardId[];
  /** Клик по карте; `undefined` — рука неактивна (не свой ход). */
  onSelect?: (card: CardId) => void;
}

const FAN_STEP_DEG = 6;
const FAN_ARC_RAISE_PX = 10;
const SELECTED_RAISE_PX = 28;

/** HUD-панель «Рука»: карты текущего игрока веером внизу по центру; в свой ход карты кликабельны (ход кликом). */
export function Hand({ view, selected = [], onSelect }: HandProps): JSX.Element {
  const me = view.players.find((p) => p.id === view.me);
  const hand = me?.hand ?? [];
  const mid = (hand.length - 1) / 2;

  return (
    <div className={onSelect ? 'hud-panel hud-hand active' : 'hud-panel hud-hand'}>
      {hand.map((card, i) => {
        const offset = i - mid;
        const isWild = card.kind === 'wild-location' || card.kind === 'wild-industry';
        const isSelected = selected.includes(card.id);
        const raise = Math.abs(offset) * FAN_ARC_RAISE_PX - (isSelected ? SELECTED_RAISE_PX : 0);
        const className = ['hand-card', isWild ? 'wild' : '', isSelected ? 'selected' : ''].filter(Boolean).join(' ');
        const style = { transform: `rotate(${offset * FAN_STEP_DEG}deg) translateY(${raise}px)` };
        const label = cardLabel(card);
        const face = <img src={cardArt(card)} alt={label} draggable={false} />;
        return onSelect ? (
          <button
            key={card.id}
            type="button"
            className={className}
            style={style}
            title={label}
            aria-label={label}
            onClick={() => onSelect(card.id)}
          >
            {face}
          </button>
        ) : (
          <div key={card.id} className={className} style={style} title={label}>
            {face}
          </div>
        );
      })}
    </div>
  );
}
