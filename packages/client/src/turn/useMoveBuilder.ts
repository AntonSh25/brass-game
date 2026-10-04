import { legalActions } from '@brass/engine';
import type { Action, PlayerView } from '@brass/engine';
import type { ClientMsg } from '@brass/server/src/protocol';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IDLE,
  activeCard,
  boardTargets,
  reduceBuilder,
  syncWithView,
  type BoardTargets,
  type BuilderCtx,
  type BuilderEvent,
  type BuilderState,
} from './moveBuilder';
import { actionAvailability, asState, type Availability, type Mode } from './targets';

export interface MoveBuilder {
  state: BuilderState;
  ctx: BuilderCtx;
  dispatch: (event: BuilderEvent) => void;
  targets: BoardTargets;
  /** Доступность кнопок `ActionBar` для выбранной карты (`null` — карта не выбрана). */
  availability: Record<Mode, Availability> | null;
  isMyTurn: boolean;
  /** Отправить подтверждённый ход (только из шага `confirm` без ошибки и при связи с сервером). */
  submit: () => void;
}

function isFromEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

/**
 * React-обвязка сборщика хода (`moveBuilder.ts`): `legalActions` на каждый
 * новый `view`, пересверка состояния (`syncWithView`), Esc — шаг назад,
 * отправка хода на сервер.
 */
export function useMoveBuilder(view: PlayerView, send: (msg: ClientMsg) => void, connected: boolean): MoveBuilder {
  const isMyTurn = view.phase === 'playing' && view.turnOrder[view.turnIndex] === view.me;
  const actions = useMemo<Action[]>(() => (isMyTurn ? legalActions(asState(view), view.me) : []), [view, isMyTurn]);
  const ctx = useMemo<BuilderCtx>(() => ({ view, actions }), [view, actions]);

  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const [state, setState] = useState<BuilderState>(IDLE);

  useEffect(() => {
    setState((s) => syncWithView(s, ctx));
  }, [ctx]);

  const dispatch = useCallback((event: BuilderEvent) => {
    setState((s) => reduceBuilder(s, event, ctxRef.current));
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || isFromEditableTarget(event.target)) return;
      dispatch({ t: 'back' });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const targets = useMemo(() => boardTargets(state, ctx), [state, ctx]);
  const card = activeCard(state);
  const availability = useMemo(
    () => (card ? actionAvailability(view, actions, card) : null),
    [card, view, actions],
  );

  const submit = useCallback(() => {
    if (state.step !== 'confirm' || state.error || !connected) return;
    send({ t: 'action', action: state.draft });
    setState(IDLE);
  }, [state, connected, send]);

  return useMemo(
    () => ({ state, ctx, dispatch, targets, availability, isMyTurn, submit }),
    [state, ctx, dispatch, targets, availability, isMyTurn, submit],
  );
}
