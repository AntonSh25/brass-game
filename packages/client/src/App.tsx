import { useEffect, useState } from 'react';
import { Calibrator } from './calibrate/Calibrator';
import { DisplacedNotice } from './DisplacedNotice';
import { Hand } from './hud/Hand';
import { Log } from './hud/Log';
import { Markets } from './hud/Markets';
import { Players } from './hud/Players';
import { Lobby } from './lobby/Lobby';
import { Table } from './table/Table';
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
 *   - `Log` — нижний левый угол (не правый!) — правый нижний угол оставлен
 *     свободным для панели действий хода из Task 6;
 *   - `Hand` — низ по центру, веер карт руки.
 */
function GameHud({ view, conn }: { view: PlayerView; conn: UseConnection }): JSX.Element {
  return (
    <>
      <Players view={view} seats={conn.seats} />
      <Markets view={view} />
      <Log log={conn.log} seats={conn.seats} />
      <Hand view={view} />
    </>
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
    return <Lobby conn={conn} />;
  }
  return (
    <Table view={conn.view} seats={conn.seats} hud={<GameHud view={conn.view} conn={conn} />} />
  );
}
