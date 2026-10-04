import { INDUSTRY_NAMES, type Action, type PlayerView } from '@brass/engine';
import { useMemo } from 'react';
import type { BuilderEvent, BuilderState } from '../turn/moveBuilder';
import { draftChoices } from '../turn/sources';
import { describeAction } from './actions';
import { romanNumeral } from './format';

type ConfirmState = Extract<BuilderState, { step: 'confirm' }>;

export interface ConfirmCardProps {
  state: ConfirmState;
  view: PlayerView;
  connected: boolean;
  dispatch: (event: BuilderEvent) => void;
  submit: () => void;
}

/** Короткая подпись варианта постройки на слоте — отрасль и уровень жетона. */
function optionLabel(action: Action, view: PlayerView): string {
  if (action.type !== 'build') return describeAction(action, view);
  const name = INDUSTRY_NAMES[action.industry];
  const level = view.players.find((p) => p.id === view.me)?.matStack[action.industry]?.[0];
  const capitalized = name[0]!.toUpperCase() + name.slice(1);
  return level === undefined ? capitalized : `${capitalized} ${romanNumeral(level)}`;
}

/**
 * Окно подтверждения хода: описание, переключатель вариантов (разные
 * отрасли на слоте), источники ресурсов со списком «изменить» (только где
 * есть альтернатива), ошибка проверки и кнопки «Сделать ход» / «Отмена».
 * Используется и у цели на поле (`MovePopup`), и в центре HUD.
 */
export function ConfirmCard({ state, view, connected, dispatch, submit }: ConfirmCardProps): JSX.Element {
  const choices = useMemo(() => draftChoices(view, state.draft), [view, state.draft]);
  const selectedIndex = state.options.indexOf(state.draft);

  return (
    <div className="move-confirm" onPointerDown={(e) => e.stopPropagation()}>
      <p className="move-title">{describeAction(state.draft, view)}</p>

      {state.options.length > 1 && (
        <div className="move-options">
          {state.options.map((option, i) => (
            <button
              key={i}
              type="button"
              className={i === selectedIndex ? 'selected' : undefined}
              onClick={() => dispatch({ t: 'pickOption', index: i })}
            >
              {optionLabel(option, view)}
            </button>
          ))}
        </div>
      )}

      {choices.length > 0 && (
        <ul className="move-choices">
          {choices.map((choice) => (
            <li key={choice.key}>
              <span className="choice-label">{choice.label}:</span>{' '}
              <select
                value=""
                onChange={(e) => {
                  const alt = choice.alternatives[Number(e.target.value)];
                  if (alt) dispatch({ t: 'replaceDraft', action: alt.action });
                }}
              >
                <option value="">{choice.current} · изменить</option>
                {choice.alternatives.map((alt, i) => (
                  <option key={i} value={i}>
                    {alt.label}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}

      {state.error && <p className="move-error">{state.error}</p>}

      <div className="move-buttons">
        <button type="button" onClick={submit} disabled={!connected || !!state.error}>
          Сделать ход
        </button>
        <button type="button" onClick={() => dispatch({ t: 'back' })}>
          Отмена
        </button>
      </div>
    </div>
  );
}
