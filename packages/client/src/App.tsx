import { useEffect, useState } from 'react';
import { Calibrator } from './calibrate/Calibrator';
import { DisplacedNotice } from './DisplacedNotice';
import { Lobby } from './lobby/Lobby';
import { Table } from './table/Table';
import { useConnection } from './net/useConnection';

function useHash(): string {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const onHashChange = (): void => setHash(location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  return hash;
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
  return <Table conn={conn} />;
}
