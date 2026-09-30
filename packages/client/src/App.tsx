import { useEffect, useState } from 'react';
import { Calibrator } from './calibrate/Calibrator';
import { DisplacedNotice } from './DisplacedNotice';
import { ActionPanel } from './hud/ActionPanel';
import { Hand } from './hud/Hand';
import { Log } from './hud/Log';
import { Markets } from './hud/Markets';
import { Players } from './hud/Players';
import { Lobby } from './lobby/Lobby';
import { Table } from './table/Table';
import type { Highlight } from './table/Board';
import { useConnection } from './net/useConnection';
import type { UseConnection } from './net/useConnection';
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

/**
 * Раскладка HUD поверх стола (см. `Table.tsx`: `hud` рендерится в
 * абсолютно позиционированном слое с `pointer-events: none`, отдельные
 * панели включают его обратно через CSS, см. `theme.css`):
 *   - `Players` — верхний левый угол;
 *   - `Markets` — верхний правый угол;
 *   - `Log` — нижний левый угол (не правый!);
 *   - `Hand` — низ по центру, веер карт руки;
 *   - `ActionPanel` — правый нижний угол/правая сторона (Task 6): вкладки
 *     типов хода из `legalActions`, наведение на вариант поднимает
 *     `highlight` сюда, откуда он идёт в `Table`/`Board` для подсветки
 *     цели на 3D-поле.
 */
function GameHud({
  view,
  conn,
  highlight,
  onHighlight,
}: {
  view: PlayerView;
  conn: UseConnection;
  highlight: Highlight | null;
  onHighlight: (h: Highlight | null) => void;
}): JSX.Element {
  return (
    <>
      <Players view={view} seats={conn.seats} />
      <Markets view={view} />
      <Log log={conn.log} seats={conn.seats} />
      <Hand view={view} />
      <ActionPanel
        view={view}
        seats={conn.seats}
        send={conn.send}
        error={conn.error}
        onHighlight={onHighlight}
      />
    </>
  );
}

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
  if (!conn.view) {
    return <Lobby conn={conn} />;
  }
  return (
    <Table
      view={conn.view}
      seats={conn.seats}
      highlight={highlight}
      presence={conn.presence}
      me={conn.me}
      send={conn.send}
      hud={
        <GameHud view={conn.view} conn={conn} highlight={highlight} onHighlight={setHighlight} />
      }
    />
  );
}
