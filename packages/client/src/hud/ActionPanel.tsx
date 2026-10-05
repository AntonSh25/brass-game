import type { PlayerId, PlayerView } from '@brass/engine';
import type { SeatInfo } from '@brass/server/src/protocol';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { actionPanelTitle, rankPlayers } from './actions';

export interface ActionPanelProps {
  view: PlayerView;
  seats: SeatInfo[];
  /** Последняя ошибка сервера (`ConnState.error`) — показывается тостом, пока не истечёт таймер. */
  error?: string;
  /** Счётчик `ConnState.errorSeq` (M1) — растёт на каждое `error`-сообщение,
   * даже если `reason` дословно совпал с предыдущим; используется вместо
   * самого `error` как зависимость эффекта тоста, чтобы повторная одинаковая
   * ошибка тоже перезапускала таймер показа. */
  errorSeq: number;
  /** Содержимое под статусом хода — `ActionBar` в свой ход. */
  children?: ReactNode;
  /** Можно отменить свой последний ход (пока после него никто не сходил). */
  canUndo?: boolean;
  onUndo?: () => void;
  /** Кто последним отменил ход и счётчик (`ConnState.undoneSeq`) — для уведомления. */
  undoneBy?: string;
  undoneSeq?: number;
}

function nameOf(id: PlayerId | undefined, seats: SeatInfo[]): string {
  if (!id) return '…';
  return seats.find((s) => s.id === id)?.name ?? id;
}

/**
 * HUD-панель хода (справа внизу). Сам ход собирается кликами — рука,
 * `ActionBar`, цели на поле (см. `turn/moveBuilder.ts`); здесь только чей
 * ход, сколько действий осталось, тост ошибки сервера и итог партии
 * (`rankPlayers` — посчитанного `score` в `PlayerView` нет).
 */
export function ActionPanel({
  view,
  seats,
  error,
  errorSeq,
  children,
  canUndo = false,
  onUndo,
  undoneBy,
  undoneSeq = 0,
}: ActionPanelProps): JSX.Element {
  const [toast, setToast] = useState<string | null>(null);

  // M1: игнорируем ошибки, случившиеся ДО монтирования этой панели (например,
  // тост из лобби, полученный ещё до старта партии).
  const mountSeqRef = useRef(errorSeq);
  useEffect(() => {
    if (!error || errorSeq <= mountSeqRef.current) return;
    setToast(error);
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
    // Зависимость — именно errorSeq (не error): повторная ошибка с тем же
    // текстом обязана заново показать тост и перезапустить таймер.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorSeq]);

  // Соперник отменил свой ход — короткое уведомление (своя отмена видна и так).
  const [notice, setNotice] = useState<string | null>(null);
  const mountUndoneRef = useRef(undoneSeq);
  useEffect(() => {
    if (undoneSeq <= mountUndoneRef.current || !undoneBy || undoneBy === view.me) return;
    setNotice(`${nameOf(undoneBy, seats)}: ход отменён`);
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undoneSeq]);

  const currentPlayerId = view.turnOrder[view.turnIndex];
  const isMyTurn = view.phase === 'playing' && currentPlayerId === view.me;

  return (
    <div className="hud-panel hud-actions">
      <h3>{actionPanelTitle(view.phase)}</h3>
      {view.phase === 'finished' ? (
        <ol className="action-ranking">
          {rankPlayers(view).map((id, i) => (
            <li key={id}>
              <span className="rank-pos">{i + 1}.</span> {nameOf(id, seats)}
            </li>
          ))}
        </ol>
      ) : isMyTurn ? (
        <p className="turn-status">Ваш ход. Осталось действий: {view.actionsLeft}</p>
      ) : (
        <p>Ходит {nameOf(currentPlayerId, seats)}…</p>
      )}
      {children}
      {canUndo && onUndo && (
        <button type="button" className="undo" onClick={onUndo}>
          Отменить последний ход
        </button>
      )}
      {notice && <div className="toast notice">{notice}</div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
