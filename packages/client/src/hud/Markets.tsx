import type { PlayerView } from '@brass/engine';
import { CARD_BACK } from '../art/art';
import { eraLabel, marketBuyPrice } from './format';

export interface MarketsProps {
  view: PlayerView;
  /** Звук включён и переключатель (необязательно — в калибраторе/тестах панели без звука). */
  soundOn?: boolean;
  onToggleSound?: () => void;
}

/** HUD-панель «Рынки»: кубы угля/железа и текущая цена покупки, эпоха/раунд, колода. */
export function Markets({ view, soundOn, onToggleSound }: MarketsProps): JSX.Element {
  return (
    <div className="hud-panel hud-markets">
      <h3>Рынки</h3>
      <div className="market-row">
        <span className="market-label">Уголь</span>
        <span>{view.coalMarket} куб.</span>
        <span>£{marketBuyPrice('coal', view.coalMarket)}</span>
      </div>
      <div className="market-row">
        <span className="market-label">Железо</span>
        <span>{view.ironMarket} куб.</span>
        <span>£{marketBuyPrice('iron', view.ironMarket)}</span>
      </div>
      <div className="market-meta">
        <span>{eraLabel(view.era)}</span>
        <span>Раунд {view.round}</span>
        {onToggleSound && (
          <button
            type="button"
            className="sound-toggle"
            onClick={onToggleSound}
            aria-pressed={soundOn}
          >
            Звук: {soundOn ? 'вкл' : 'выкл'}
          </button>
        )}
        <span className="deck">
          <img src={CARD_BACK} alt="" /> Колода: {view.deckCount}
        </span>
      </div>
    </div>
  );
}
