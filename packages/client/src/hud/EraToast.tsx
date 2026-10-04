import type { PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { useEffect, useRef, useState } from 'react';
import { lastEraEnd } from './finalScore';

const SHOW_MS = 7000;

export interface EraToastProps {
  view: PlayerView;
  seats: SeatInfo[];
}

/**
 * Сообщение о конце эпохи с ОП, набранными каждым игроком. Показывается
 * только для конца эпохи, случившегося при открытой вкладке (не при входе в
 * партию, где он уже в журнале).
 */
export function EraToast({ view, seats }: EraToastProps): JSX.Element | null {
  const latest = lastEraEnd(view.log);
  const seenIndex = useRef<number>(latest?.index ?? -1);
  const [shown, setShown] = useState<NonNullable<typeof latest> | null>(null);

  useEffect(() => {
    if (!latest || latest.index <= seenIndex.current) return;
    seenIndex.current = latest.index;
    setShown(latest);
    const id = setTimeout(() => setShown(null), SHOW_MS);
    return () => clearTimeout(id);
  }, [latest]);

  if (!shown) return null;
  const nameOf = (id: string): string => seats.find((s) => s.id === id)?.name ?? id;
  const entries = Object.entries(shown.vp).sort((a, b) => b[1] - a[1]);
  return (
    <div className="hud-panel era-toast" role="status">
      <h3>{shown.era === 'canal' ? 'Конец эпохи каналов' : 'Конец эпохи железных дорог'}</h3>
      <ul>
        {entries.map(([id, vp]) => (
          <li key={id}>
            <span>{nameOf(id)}</span>
            <span>+{vp} ОП</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
