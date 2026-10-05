import { memo, useCallback, useEffect, useState } from 'react';
import { Calibrator } from './calibrate/Calibrator';
import { ConnectionBanner } from './ConnectionBanner';
import { DisplacedNotice } from './DisplacedNotice';
import { ErrorBoundary } from './ErrorBoundary';
import { ActionBar } from './hud/ActionBar';
import { ActionPanel } from './hud/ActionPanel';
import { ConfirmCard } from './hud/ConfirmCard';
import { DevelopDialog } from './hud/DevelopDialog';
import { EraToast } from './hud/EraToast';
import { MatPanel } from './hud/MatPanel';
import { GameOver } from './hud/GameOver';
import { Hand } from './hud/Hand';
import { Log } from './hud/Log';
import { Markets } from './hud/Markets';
import { Players } from './hud/Players';
import { Lobby } from './lobby/Lobby';
import { Table } from './table/Table';
import { MovePopup, draftAnchor } from './table/MovePopup';
import { isSlotId } from './table/hover';
import { selectedCards } from './turn/moveBuilder';
import { useMoveBuilder, type MoveBuilder } from './turn/useMoveBuilder';
import { useGameSounds } from './sound/useGameSounds';
import { useConnection } from './net/useConnection';
import type { ClientMsg, SeatInfo } from '@brass/server/src/protocol';
import type { PlayerView } from '@brass/engine';

function useHash(): string {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const onHashChange = (): void => setHash(location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return hash;
}

interface GameHudProps {
  view: PlayerView;
  seats: SeatInfo[];
  error: string | undefined;
  errorSeq: number;
  connected: boolean;
  builder: MoveBuilder;
  canUndo: boolean;
  undoneBy?: string;
  undoneSeq: number;
  send: (msg: ClientMsg) => void;
  soundOn: boolean;
  onToggleSound: () => void;
}

/**
 * Раскладка HUD поверх стола (см. `Table.tsx`: `hud` рендерится в
 * абсолютно позиционированном слое с `pointer-events: none`, отдельные
 * панели включают его обратно через CSS, см. `theme.css`):
 *   - `Players` — верхний левый угол;
 *   - `Markets` — верхний правый угол;
 *   - `Log` — нижний левый угол, источник — `view.log`;
 *   - `Hand` — низ по центру: карты руки (ход кликом, `turn/moveBuilder.ts`);
 *   - `DevelopDialog` / `ConfirmCard` — по центру, для шагов без цели на
 *     поле (развитие, заём, пас, разведка); подтверждение хода с целью на
 *     поле рисует `MovePopup` внутри сцены (см. `Game`);
 *   - `ActionPanel` — правый нижний угол: чей ход, `ActionBar` (подсказка
 *     шага и действия выбранной карты), тост ошибки, итог.
 *
 * `React.memo` (I4): принимает `view`/`seats`/… ПО ОТДЕЛЬНОСТИ, а не весь
 * `UseConnection` (тот пересоздаётся на каждый рендер `App`).
 */
const GameHud = memo(function GameHud({
  view,
  seats,
  error,
  errorSeq,
  connected,
  builder,
  canUndo,
  undoneBy,
  undoneSeq,
  send,
  soundOn,
  onToggleSound,
}: GameHudProps): JSX.Element {
  const { state, ctx, dispatch, availability, isMyTurn, submit } = builder;
  const [matOf, setMatOf] = useState<string | null>(null);
  const confirmInHud = state.step === 'confirm' && draftAnchor(state.draft) === null;
  return (
    <>
      <Players
        view={view}
        seats={seats}
        onOpenMat={(id) => setMatOf((cur) => (cur === id ? null : id))}
      />
      {matOf && (
        <MatPanel view={view} seats={seats} playerId={matOf} onClose={() => setMatOf(null)} />
      )}
      <Markets view={view} soundOn={soundOn} onToggleSound={onToggleSound} />
      <Log log={view.log} seats={seats} />
      <Hand
        view={view}
        selected={selectedCards(state)}
        onSelect={isMyTurn ? (card) => dispatch({ t: 'selectCard', card }) : undefined}
      />
      {state.step === 'develop' && <DevelopDialog state={state} ctx={ctx} dispatch={dispatch} />}
      {confirmInHud && state.step === 'confirm' && (
        <div className="hud-panel hud-confirm">
          <ConfirmCard
            state={state}
            view={view}
            connected={connected}
            dispatch={dispatch}
            submit={submit}
          />
        </div>
      )}
      <EraToast view={view} seats={seats} />
      {view.phase === 'finished' && <GameOver view={view} seats={seats} />}
      <ActionPanel
        view={view}
        seats={seats}
        error={error}
        errorSeq={errorSeq}
        canUndo={canUndo && connected}
        onUndo={() => {
          dispatch({ t: 'reset' });
          send({ t: 'undo' });
        }}
        undoneBy={undoneBy}
        undoneSeq={undoneSeq}
      >
        {isMyTurn && <ActionBar state={state} availability={availability} dispatch={dispatch} />}
      </ActionPanel>
    </>
  );
});

interface GameProps {
  conn: ReturnType<typeof useConnection>;
  view: PlayerView;
}

/** Партия: 3D-стол, HUD и сборщик хода кликом (хук нужен только при наличии `view`). */
function Game({ conn, view }: GameProps): JSX.Element {
  const connected = conn.status === 'open';
  const builder = useMoveBuilder(view, conn.send, connected);
  const sound = useGameSounds(view);
  const { state, dispatch, targets, submit } = builder;

  const onPick = useCallback(
    (id: string) =>
      dispatch(isSlotId(id) ? { t: 'clickSlot', slot: id } : { t: 'clickLink', link: id }),
    [dispatch],
  );

  const onMiss = useCallback(() => dispatch({ t: 'miss' }), [dispatch]);

  const anchor = state.step === 'confirm' ? draftAnchor(state.draft) : null;
  const popup =
    state.step === 'confirm' && anchor ? (
      <MovePopup at={anchor}>
        <ConfirmCard
          state={state}
          view={view}
          connected={connected}
          dispatch={dispatch}
          submit={submit}
        />
      </MovePopup>
    ) : null;

  return (
    <Table
      view={view}
      seats={conn.seats}
      targets={builder.isMyTurn ? targets : null}
      onPick={onPick}
      onMiss={onMiss}
      popup={popup}
      presence={conn.presence}
      me={conn.me}
      send={conn.send}
      hud={
        <GameHud
          view={view}
          seats={conn.seats}
          error={conn.error}
          errorSeq={conn.errorSeq}
          connected={connected}
          builder={builder}
          canUndo={conn.canUndo}
          undoneBy={conn.undoneBy}
          undoneSeq={conn.undoneSeq}
          send={conn.send}
          soundOn={sound.on}
          onToggleSound={sound.toggle}
        />
      }
    />
  );
}

export default function App(): JSX.Element {
  const conn = useConnection();
  const hash = useHash();

  if (hash === '#calibrate') {
    return <Calibrator />;
  }
  if (conn.displaced) {
    return <DisplacedNotice onTakeOver={conn.takeOver} />;
  }

  if (!conn.view) {
    return (
      <ErrorBoundary>
        <ConnectionBanner status={conn.status} />
        <Lobby conn={conn} />
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary>
      <ConnectionBanner status={conn.status} />
      <Game conn={conn} view={conn.view} />
    </ErrorBoundary>
  );
}
