import { activeMode, stepHint, type BuilderEvent, type BuilderState } from '../turn/moveBuilder';
import { MODES, type Availability, type Mode } from '../turn/targets';

const MODE_LABEL: Record<Mode, string> = {
  build: 'Строить',
  network: 'Сеть',
  develop: 'Развить',
  sell: 'Продать',
  loan: 'Заём',
  pass: 'Пас',
  scout: 'Разведка',
};

export interface ActionBarProps {
  state: BuilderState;
  availability: Record<Mode, Availability> | null;
  dispatch: (event: BuilderEvent) => void;
}

/** Строка над рукой (ход кликом): подсказка шага, кнопки действий выбранной карты, «Готово» там, где оно нужно. */
export function ActionBar({ state, availability, dispatch }: ActionBarProps): JSX.Element {
  const active = activeMode(state);
  const doneLabel =
    state.step === 'sell'
      ? `Готово (${state.sales.length})`
      : state.step === 'network-second'
        ? 'Готово (одна связь)'
        : state.step === 'scout'
          ? `Готово (${state.cards.length}/3)`
          : null;
  const doneEnabled =
    (state.step === 'sell' && state.sales.length > 0) ||
    state.step === 'network-second' ||
    (state.step === 'scout' && state.cards.length === 3);

  return (
    <div className="hud-panel hud-action-bar">
      <p className="action-hint">{stepHint(state)}</p>
      {availability && (
        <div className="action-modes">
          {MODES.map((mode) => {
            const a = availability[mode];
            return (
              <button
                key={mode}
                type="button"
                className={mode === active ? 'selected' : undefined}
                disabled={!a.enabled}
                title={a.reason}
                onClick={() => dispatch({ t: 'mode', mode })}
              >
                {MODE_LABEL[mode]}
              </button>
            );
          })}
          {doneLabel && (
            <button type="button" className="done" disabled={!doneEnabled} onClick={() => dispatch({ t: 'done' })}>
              {doneLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
