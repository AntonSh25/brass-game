import { memo, useEffect, useState } from 'react';
import { Calibrator } from './calibrate/Calibrator';
import { ConnectionBanner } from './ConnectionBanner';
import { DisplacedNotice } from './DisplacedNotice';
import { ErrorBoundary } from './ErrorBoundary';
import { ActionPanel } from './hud/ActionPanel';
import { Hand } from './hud/Hand';
import { Log } from './hud/Log';
import { Markets } from './hud/Markets';
import { Players } from './hud/Players';
import { Lobby } from './lobby/Lobby';
import { Table } from './table/Table';
import type { Highlight } from './table/Board';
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
  send: (msg: ClientMsg) => void;
  error: string | undefined;
  errorSeq: number;
  connected: boolean;
  onHighlight: (h: Highlight | null) => void;
}

/**
 * Раскладка HUD поверх стола (см. `Table.tsx`: `hud` рендерится в
 * абсолютно позиционированном слое с `pointer-events: none`, отдельные
 * панели включают его обратно через CSS, см. `theme.css`):
 *   - `Players` — верхний левый угол;
 *   - `Markets` — верхний правый угол;
 *   - `Log` — нижний левый угол (не правый!), источник — `view.log` (M2:
 *     полная история партии от сервера, переживает F5 без своего состояния);
 *   - `Hand` — низ по центру, веер карт руки;
 *   - `ActionPanel` — правый нижний угол/правая сторона (Task 6): вкладки
 *     типов хода из `legalActions`, наведение на вариант поднимает
 *     `highlight` сюда, откуда он идёт в `Table`/`Board` для подсветки
 *     цели на 3D-поле.
 *
 * `React.memo` (I4, final-fix-brief.md): принимает `view`/`seats`/`send`/…
 * ПО ОТДЕЛЬНОСТИ, а не весь `UseConnection` целиком — тот объект пересоздаётся
 * на каждый рендер `App` (спред `{...state, ...}` в `useConnection`), так что
 * memo с ним в пропах было бы бессмысленно: он "меняется" каждый раз, даже
 * когда ничего из реально нужного HUD не изменилось.
 */
const GameHud = memo(function GameHud({
  view,
  seats,
  send,
  error,
  errorSeq,
  connected,
  onHighlight,
}: GameHudProps): JSX.Element {
  return (
    <>
      <Players view={view} seats={seats} />
      <Markets view={view} />
      <Log log={view.log} seats={seats} />
      <Hand view={view} />
      <ActionPanel
        view={view}
        seats={seats}
        send={send}
        error={error}
        errorSeq={errorSeq}
        connected={connected}
        onHighlight={onHighlight}
      />
    </>
  );
});

export default function App(): JSX.Element {
  const conn = useConnection();
  const hash = useHash();
  const [highlight, setHighlight] = useState<Highlight | null>(null);

  if (hash === '#calibrate') {
    return <Calibrator />;
  }
  if (conn.displaced) {
    return <DisplacedNotice onTakeOver={conn.takeOver} />;
  }

  const connected = conn.status === 'open';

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
      <Table
        view={conn.view}
        seats={conn.seats}
        highlight={highlight}
        presence={conn.presence}
        me={conn.me}
        send={conn.send}
        hud={
          <GameHud
            view={conn.view}
            seats={conn.seats}
            send={conn.send}
            error={conn.error}
            errorSeq={conn.errorSeq}
            connected={connected}
            onHighlight={setHighlight}
          />
        }
      />
    </ErrorBoundary>
  );
}
