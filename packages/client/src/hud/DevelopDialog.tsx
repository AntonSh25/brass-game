import { INDUSTRY_NAMES, type Industry } from '@brass/engine';
import { developAddable, type BuilderCtx, type BuilderEvent, type BuilderState } from '../turn/moveBuilder';
import { romanNumeral } from './format';

const INDUSTRIES: Industry[] = ['cotton', 'manufacturer', 'pottery', 'coal', 'iron', 'brewery'];

export interface DevelopDialogProps {
  state: Extract<BuilderState, { step: 'develop' }>;
  ctx: BuilderCtx;
  dispatch: (event: BuilderEvent) => void;
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** Выбор жетонов для «Развить»: до двух, в т.ч. два жетона одной отрасли (счётчики − / +). */
export function DevelopDialog({ state, ctx, dispatch }: DevelopDialogProps): JSX.Element {
  const me = ctx.view.players.find((p) => p.id === ctx.view.me);
  const levelLabel = (industry: Industry): string => {
    const stack = me?.matStack[industry] ?? [];
    const count = state.selected.filter((i) => i === industry).length;
    const levels = stack.slice(0, count + 1).map(romanNumeral);
    return levels.length > 0 ? levels.join(' → ') : 'нет жетонов';
  };

  return (
    <div className="hud-panel hud-develop">
      <h3>Развить</h3>
      <ul>
        {INDUSTRIES.filter((i) => (me?.matStack[i]?.length ?? 0) > 0).map((industry) => {
          const count = state.selected.filter((i) => i === industry).length;
          return (
            <li key={industry}>
              <span className="develop-name">
                {capitalize(INDUSTRY_NAMES[industry])} <small>({levelLabel(industry)})</small>
              </span>
              <button type="button" disabled={count === 0} onClick={() => dispatch({ t: 'removeIndustry', industry })}>
                −
              </button>
              <span className="develop-count">{count}</span>
              <button
                type="button"
                disabled={!developAddable(state, ctx, industry)}
                onClick={() => dispatch({ t: 'addIndustry', industry })}
              >
                +
              </button>
            </li>
          );
        })}
      </ul>
      <div className="move-buttons">
        <button type="button" disabled={state.selected.length === 0} onClick={() => dispatch({ t: 'done' })}>
          Далее
        </button>
        <button type="button" onClick={() => dispatch({ t: 'back' })}>
          Отмена
        </button>
      </div>
    </div>
  );
}
